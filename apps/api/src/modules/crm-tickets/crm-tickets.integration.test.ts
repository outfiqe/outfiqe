import { randomUUID } from "node:crypto";

import { addDays } from "date-fns/addDays";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { prisma } from "#db/prisma.js";
import { eventBus } from "#events/event-bus.js";
import { UserRole } from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import { crmAccessRepository } from "#modules/crm-access/crm-access.repository.js";
import { seedTenantOrganization } from "#test/integration/crm-fixtures.js";
import { ensureProductType } from "#test/integration/product-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";

const authHeaderFor = (userId: string) => {
  const { accessToken } = generateTokenpair({ sub: userId, role: UserRole.ADMIN });
  return `Bearer ${accessToken}`;
};

const createUser = (name: string, role: UserRole) =>
  prisma.user.create({
    data: {
      email: `${name.toLowerCase().replace(/\s+/g, "-")}-${randomUUID()}@outfiqe.test`,
      name,
      handle: `${name.toLowerCase().replace(/\s+/g, "-")}-${randomUUID().slice(0, 8)}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      role,
    },
  });

const seedTicketsTenant = async () => {
  const brand = await prisma.brand.create({
    data: {
      name: `Ticket Brand ${randomUUID().slice(0, 6)}`,
      contactName: "Contact",
      email: `${randomUUID()}@brand.test`,
      phone: uniquePhone(),
      instagram: `@${randomUUID().slice(0, 8)}`,
    },
  });
  const product = await prisma.product.create({
    data: {
      brandId: brand.id,
      name: "Tee",
      price: 1500,
      productTypeId: await ensureProductType(),
      status: "APPROVED",
    },
  });
  const size = await prisma.productSize.create({
    data: { productId: product.id, label: "M", stock: 10 },
  });

  const { organization, adminRole } = await seedTenantOrganization({ linkedBrandId: brand.id });
  const staff = await createUser("Ticket Staff", UserRole.ADMIN);
  const membership = await prisma.membership.create({
    data: {
      organizationId: organization.id,
      userId: staff.id,
      roleId: adminRole.id,
      status: "ACTIVE",
    },
  });
  await prisma.organization.update({
    where: { id: organization.id },
    data: { superAdminMembershipId: membership.id, trialEndsAt: addDays(new Date(), 10) },
  });

  const customer = await createUser("Ticket Shopper", UserRole.CUSTOMER);
  await prisma.order.create({
    data: {
      userId: customer.id,
      fullName: "Ticket Shopper",
      phone: uniquePhone(),
      address: "1 Rd",
      city: "KTM",
      paymentMethod: "COD",
      paymentStatus: "PAID",
      subtotal: 1500,
      deliveryFee: 100,
      total: 1600,
      items: {
        create: {
          productId: product.id,
          sizeId: size.id,
          qty: 1,
          unitPrice: 1500,
          listUnitPrice: 1500,
        },
      },
    },
  });

  return {
    organization,
    staff,
    membership,
    customer,
    host: `${organization.subdomain}.localhost`,
    auth: authHeaderFor(staff.id),
  };
};

describe("CRM tickets", () => {
  it("opens a complaint, advances it forward-only, and stamps resolvedAt", async () => {
    const tenant = await seedTicketsTenant();

    const created = await request(testApp)
      .post("/api/crm/tickets")
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({
        type: "COMPLAINT",
        title: "Damaged package",
        description: "Arrived torn",
        subjectType: "customer",
        subjectId: tenant.customer.id,
      });
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe("OPEN");

    const ticketId = created.body.data.id;

    const skip = await request(testApp)
      .patch(`/api/crm/tickets/${ticketId}/status`)
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({ status: "CLOSED" });
    expect(skip.status).toBe(409);
    expect(skip.body.code).toBe("INVALID_TICKET_TRANSITION");

    for (const status of ["IN_PROGRESS", "RESOLVED", "CLOSED"]) {
      const step = await request(testApp)
        .patch(`/api/crm/tickets/${ticketId}/status`)
        .set("Host", tenant.host)
        .set("Authorization", tenant.auth)
        .send({ status });
      expect(step.status).toBe(200);
      expect(step.body.data.status).toBe(status);
    }

    const finalTicket = await prisma.crmTicket.findUniqueOrThrow({ where: { id: ticketId } });
    expect(finalTicket.resolvedAt).not.toBeNull();
  });

  it("cursor-paginates the ticket list instead of returning every row unbounded", async () => {
    const tenant = await seedTicketsTenant();
    const createTicket = (title: string) =>
      request(testApp)
        .post("/api/crm/tickets")
        .set("Host", tenant.host)
        .set("Authorization", tenant.auth)
        .send({
          type: "REQUEST",
          title,
          description: "d",
          subjectType: "customer",
          subjectId: tenant.customer.id,
        });

    for (const title of ["First", "Second", "Third"]) {
      await createTicket(title);
    }

    const firstPage = await request(testApp)
      .get("/api/crm/tickets")
      .query({ limit: 2 })
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth);
    expect(firstPage.status).toBe(200);
    expect(firstPage.body.data.tickets).toHaveLength(2);
    expect(firstPage.body.data.nextCursor).not.toBeNull();

    const secondPage = await request(testApp)
      .get("/api/crm/tickets")
      .query({ limit: 2, cursor: firstPage.body.data.nextCursor })
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth);
    expect(secondPage.status).toBe(200);
    expect(secondPage.body.data.tickets).toHaveLength(1);
    expect(secondPage.body.data.nextCursor).toBeNull();

    const seenIds = new Set([
      ...firstPage.body.data.tickets.map((ticket: { id: string }) => ticket.id),
      ...secondPage.body.data.tickets.map((ticket: { id: string }) => ticket.id),
    ]);
    expect(seenIds.size).toBe(3);
  });

  it("filters the list by the day a ticket was opened", async () => {
    const tenant = await seedTicketsTenant();
    const openedOn = (title: string, createdAt: Date) =>
      prisma.crmTicket.create({
        data: {
          organizationId: tenant.organization.id,
          type: "COMPLAINT",
          title,
          description: "x",
          createdAt,
        },
      });
    await openedOn("Too early", new Date("2026-08-01T10:00:00.000Z"));
    await openedOn("In range", new Date("2026-08-15T10:00:00.000Z"));
    await openedOn("Too late", new Date("2026-08-31T10:00:00.000Z"));

    const filtered = await request(testApp)
      .get("/api/crm/tickets")
      .query({ createdFrom: "2026-08-10T00:00:00.000Z", createdTo: "2026-08-20T23:59:59.999Z" })
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth);

    expect(filtered.status).toBe(200);
    expect(filtered.body.data.tickets.map(({ title }: { title: string }) => title)).toEqual([
      "In range",
    ]);
  });

  it("lists only tickets that are still open and have no one on them", async () => {
    const tenant = await seedTicketsTenant();
    const addTicket = (title: string, status: "OPEN" | "IN_PROGRESS" | "RESOLVED") =>
      prisma.crmTicket.create({
        data: {
          organizationId: tenant.organization.id,
          type: "COMPLAINT",
          status,
          title,
          description: "x",
        },
      });
    await addTicket("Open one", "OPEN");
    await addTicket("Working one", "IN_PROGRESS");
    await addTicket("Finished one", "RESOLVED");

    const filtered = await request(testApp)
      .get("/api/crm/tickets")
      .query({ activeOnly: "true", unassignedOnly: "true" })
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth);

    expect(filtered.status).toBe(200);
    expect(filtered.body.data.tickets.map(({ title }: { title: string }) => title).sort()).toEqual([
      "Open one",
      "Working one",
    ]);
  });

  it("rejects a date range that ends before it starts", async () => {
    const tenant = await seedTicketsTenant();

    const rejected = await request(testApp)
      .get("/api/crm/tickets")
      .query({ createdFrom: "2026-08-20T00:00:00.000Z", createdTo: "2026-08-10T00:00:00.000Z" })
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth);

    expect(rejected.status).toBe(422);
  });

  it("adds an internal comment thread", async () => {
    const tenant = await seedTicketsTenant();
    const created = await request(testApp)
      .post("/api/crm/tickets")
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({
        type: "REQUEST",
        title: "Wants a refund",
        description: "Asked via DM",
        subjectType: "customer",
        subjectId: tenant.customer.id,
      });

    await request(testApp)
      .post(`/api/crm/tickets/${created.body.data.id}/comments`)
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({ body: "Checked the order — eligible." });

    const withComments = await request(testApp)
      .get(`/api/crm/tickets/${created.body.data.id}`)
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth);
    expect(withComments.body.data.comments).toHaveLength(1);
    expect(withComments.body.data.comments[0].authorName).toBe("Ticket Staff");
  });

  it("emits a CRM_ITEM_ASSIGNED event when a ticket is assigned to someone else", async () => {
    const tenant = await seedTicketsTenant();
    const other = await createUser("Assignee", UserRole.ADMIN);
    const memberRole = await prisma.role.findFirstOrThrow({
      where: { organizationId: tenant.organization.id, name: "Member" },
    });
    const otherMembership = await prisma.membership.create({
      data: {
        organizationId: tenant.organization.id,
        userId: other.id,
        roleId: memberRole.id,
        status: "ACTIVE",
      },
    });

    const created = await request(testApp)
      .post("/api/crm/tickets")
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({
        type: "COMPLAINT",
        title: "Late delivery",
        description: "Two weeks late",
        subjectType: "customer",
        subjectId: tenant.customer.id,
      });

    const publishSpy = vi.spyOn(eventBus, "publish").mockResolvedValue(undefined);

    const assigned = await request(testApp)
      .patch(`/api/crm/tickets/${created.body.data.id}/assignee`)
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({ assigneeMembershipId: otherMembership.id });

    expect(assigned.status).toBe(200);
    expect(assigned.body.data.assigneeName).toBe("Assignee");
    expect(publishSpy).toHaveBeenCalledWith(
      "crm.item.assigned",
      expect.objectContaining({
        itemKind: "ticket",
        itemId: created.body.data.id,
        assigneeUserId: other.id,
        assignedByUserId: tenant.staff.id,
      }),
    );
    publishSpy.mockRestore();
  });

  it("announces a new ticket, saying when no one is assigned yet", async () => {
    const tenant = await seedTicketsTenant();
    const publishSpy = vi.spyOn(eventBus, "publish").mockResolvedValue(undefined);

    const created = await request(testApp)
      .post("/api/crm/tickets")
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({
        type: "COMPLAINT",
        title: "Wrong size sent",
        description: "Ordered M, got L",
        subjectType: "customer",
        subjectId: tenant.customer.id,
      });

    expect(created.status).toBe(201);
    expect(publishSpy).toHaveBeenCalledWith(
      "crm.ticket.created",
      expect.objectContaining({
        organizationId: tenant.organization.id,
        ticketId: created.body.data.id,
        title: "Wrong size sent",
        assigneeUserId: null,
        createdByUserId: tenant.staff.id,
      }),
    );
    publishSpy.mockRestore();
  });

  it("rejects a ticket against a subject that isn't in this CRM and isolates tenants", async () => {
    const tenant = await seedTicketsTenant();
    const stranger = await createUser("Outsider", UserRole.CUSTOMER);

    const bad = await request(testApp)
      .post("/api/crm/tickets")
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({
        type: "REQUEST",
        title: "x",
        description: "y",
        subjectType: "customer",
        subjectId: stranger.id,
      });
    expect(bad.status).toBe(404);

    const other = await seedTicketsTenant();
    const created = await request(testApp)
      .post("/api/crm/tickets")
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({
        type: "COMPLAINT",
        title: "mine",
        description: "d",
        subjectType: "customer",
        subjectId: tenant.customer.id,
      });

    const crossGet = await request(testApp)
      .get(`/api/crm/tickets/${created.body.data.id}`)
      .set("Host", other.host)
      .set("Authorization", other.auth);
    expect(crossGet.status).toBe(404);

    const listOther = await request(testApp)
      .get("/api/crm/tickets")
      .set("Host", other.host)
      .set("Authorization", other.auth);
    expect(listOther.body.data).toEqual({ tickets: [], nextCursor: null });
  });
});

type TicketsTenant = Awaited<ReturnType<typeof seedTicketsTenant>>;

const addTicket = (
  tenant: TicketsTenant,
  title: string,
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" = "OPEN",
  customerUserId: string | null = null,
) =>
  prisma.crmTicket.create({
    data: {
      organizationId: tenant.organization.id,
      type: "COMPLAINT",
      status,
      title,
      description: "x",
      customerUserId,
    },
  });

const getAs = (
  { host, auth }: Pick<TicketsTenant, "host" | "auth">,
  path: string,
  query: Record<string, string> = {},
) => request(testApp).get(path).query(query).set("Host", host).set("Authorization", auth);

const listedTitles = (body: { data: { tickets: { title: string }[] } }) =>
  body.data.tickets.map(({ title }) => title).sort();

describe("CRM ticket search and counts", () => {
  it("searches by title or customer name, together with the status filter", async () => {
    const tenant = await seedTicketsTenant();
    await addTicket(tenant, "Torn parcel");
    await addTicket(tenant, "Refund please", "RESOLVED", tenant.customer.id);
    await addTicket(tenant, "Torn label", "RESOLVED");

    const byTitle = await getAs(tenant, "/api/crm/tickets", { q: "  torn  " });
    const byTitleAndStatus = await getAs(tenant, "/api/crm/tickets", {
      q: "torn",
      status: "RESOLVED",
    });
    const byCustomer = await getAs(tenant, "/api/crm/tickets", { q: "ticket shopper" });

    expect(listedTitles(byTitle.body)).toEqual(["Torn label", "Torn parcel"]);
    expect(listedTitles(byTitleAndStatus.body)).toEqual(["Torn label"]);
    expect(listedTitles(byCustomer.body)).toEqual(["Refund please"]);
  });

  it("counts each status for the search text and ignores the selected status", async () => {
    const tenant = await seedTicketsTenant();
    await addTicket(tenant, "Torn parcel");
    await addTicket(tenant, "Torn label", "IN_PROGRESS");
    await addTicket(tenant, "Late order");

    const counts = await getAs(tenant, "/api/crm/tickets/counts", {
      q: "torn",
      status: "OPEN",
    });

    expect(counts.status).toBe(200);
    expect(counts.body.data).toEqual({ OPEN: 1, IN_PROGRESS: 1, RESOLVED: 0, CLOSED: 0 });
  });

  it("never counts or lists another organization's tickets", async () => {
    const tenant = await seedTicketsTenant();
    const otherTenant = await seedTicketsTenant();
    await addTicket(tenant, "Torn parcel");
    await addTicket(otherTenant, "Torn parcel elsewhere");
    await addTicket(otherTenant, "Torn label elsewhere");

    const counts = await getAs(tenant, "/api/crm/tickets/counts", { q: "torn" });
    const list = await getAs(tenant, "/api/crm/tickets", { q: "torn" });
    const outsider = await getAs(
      { host: tenant.host, auth: otherTenant.auth },
      "/api/crm/tickets/counts",
    );

    expect(counts.body.data.OPEN).toBe(1);
    expect(listedTitles(list.body)).toEqual(["Torn parcel"]);
    expect(outsider.status).toBe(403);
  });

  it("does not match customer names for a member who cannot view customers", async () => {
    const tenant = await seedTicketsTenant();
    await addTicket(tenant, "Refund please", "OPEN", tenant.customer.id);
    const agent = await createUser("Support Agent", UserRole.ADMIN);
    const role = await crmAccessRepository.createRole({
      organizationId: tenant.organization.id,
      name: "Tickets only",
      isBuiltIn: false,
      permissionKeys: ["tickets:read"],
    });
    await prisma.membership.create({
      data: {
        organizationId: tenant.organization.id,
        userId: agent.id,
        roleId: role.id,
        status: "ACTIVE",
      },
    });
    const asAgent = { host: tenant.host, auth: authHeaderFor(agent.id) };

    const byCustomer = await getAs(asAgent, "/api/crm/tickets", { q: "Ticket Shopper" });
    const byCustomerCounts = await getAs(asAgent, "/api/crm/tickets/counts", {
      q: "Ticket Shopper",
    });
    const byTitle = await getAs(asAgent, "/api/crm/tickets", { q: "refund" });

    expect(byCustomer.body.data.tickets).toEqual([]);
    expect(byCustomerCounts.body.data.OPEN).toBe(0);
    expect(listedTitles(byTitle.body)).toEqual(["Refund please"]);
  });
});
