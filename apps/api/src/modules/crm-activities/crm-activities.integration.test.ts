import { randomUUID } from "node:crypto";

import { addDays } from "date-fns/addDays";
import { endOfDay } from "date-fns/endOfDay";
import { startOfDay } from "date-fns/startOfDay";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { prisma } from "#db/prisma.js";
import { UserRole } from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import { crmActivitiesRepository } from "#modules/crm-activities/crm-activities.repository.js";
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

const seedActivitiesTenant = async () => {
  const brand = await prisma.brand.create({
    data: {
      name: `Activity Brand ${randomUUID().slice(0, 6)}`,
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
  const staff = await createUser("Activity Staff", UserRole.ADMIN);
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

  const customer = await createUser("Timeline Shopper", UserRole.CUSTOMER);
  const order = await prisma.order.create({
    data: {
      userId: customer.id,
      fullName: "Timeline Shopper",
      phone: uniquePhone(),
      address: "1 Rd",
      city: "KTM",
      paymentMethod: "COD",
      paymentStatus: "PAID",
      subtotal: 3000,
      deliveryFee: 100,
      total: 3100,
      items: {
        create: {
          productId: product.id,
          sizeId: size.id,
          qty: 2,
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
    order,
    host: `${organization.subdomain}.localhost`,
    auth: authHeaderFor(staff.id),
  };
};

describe("CRM activities & timeline", () => {
  it("logs an activity and merges it with live order history in the timeline", async () => {
    const tenant = await seedActivitiesTenant();

    const logged = await request(testApp)
      .post("/api/crm/activities")
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({
        subjectType: "customer",
        subjectId: tenant.customer.id,
        type: "CALL",
        body: "Discussed the spring restock",
      });
    expect(logged.status).toBe(201);
    expect(logged.body.data.authorName).toBe("Activity Staff");

    const timeline = await request(testApp)
      .get("/api/crm/timeline")
      .query({ subjectType: "customer", subjectId: tenant.customer.id })
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth);

    expect(timeline.status).toBe(200);
    expect(timeline.body.data.partial).toBe(false);
    const kinds = timeline.body.data.entries.map((entry: { kind: string }) => entry.kind);
    expect(kinds).toContain("activity");
    expect(kinds).toContain("order");

    const orderEntry = timeline.body.data.entries.find(
      (entry: { kind: string }) => entry.kind === "order",
    );
    expect(orderEntry.orderId).toBe(tenant.order.id);
    expect(orderEntry.amount).toBe(3000);
  });

  it("returns an activities-only timeline with partial:true when the live merge fails", async () => {
    const tenant = await seedActivitiesTenant();
    await request(testApp)
      .post("/api/crm/activities")
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({
        subjectType: "customer",
        subjectId: tenant.customer.id,
        type: "NOTE",
        body: "left a note",
      });

    const spy = vi
      .spyOn(crmActivitiesRepository, "timelineForSubject")
      .mockRejectedValueOnce(new Error("db blew up"));

    const timeline = await request(testApp)
      .get("/api/crm/timeline")
      .query({ subjectType: "customer", subjectId: tenant.customer.id })
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth);

    expect(timeline.status).toBe(200);
    expect(timeline.body.data.partial).toBe(true);
    expect(
      timeline.body.data.entries.every((entry: { kind: string }) => entry.kind === "activity"),
    ).toBe(true);
    spy.mockRestore();
  });

  it("rejects an activity against a subject that isn't in this CRM", async () => {
    const tenant = await seedActivitiesTenant();
    const stranger = await createUser("Nobody", UserRole.CUSTOMER);

    const response = await request(testApp)
      .post("/api/crm/activities")
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({ subjectType: "customer", subjectId: stranger.id, type: "NOTE", body: "x" });

    expect(response.status).toBe(404);
    expect(response.body.code).toBe("SUBJECT_NOT_FOUND");
  });

  it("logs against a partner and a deal subject, and lists then deletes an activity", async () => {
    const tenant = await seedActivitiesTenant();

    const partner = await createUser("Partner Muse", UserRole.CUSTOMER);
    const product = await prisma.product.findFirstOrThrow({
      where: { brand: { linkedOrganization: { id: tenant.organization.id } } },
    });
    await prisma.creatorLink.create({
      data: {
        creatorId: partner.id,
        productId: product.id,
        token: randomUUID(),
        type: "EXTERNAL_REUSABLE",
      },
    });

    const leadStage = await prisma.pipelineStage.create({
      data: { organizationId: tenant.organization.id, name: "Lead", sortOrder: 0 },
    });
    const deal = await prisma.deal.create({
      data: {
        organizationId: tenant.organization.id,
        stageId: leadStage.id,
        title: "Collab",
        partnerCreatorId: partner.id,
      },
    });

    const partnerActivity = await request(testApp)
      .post("/api/crm/activities")
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({ subjectType: "partner", subjectId: partner.id, type: "EMAIL", body: "sent brief" });
    expect(partnerActivity.status).toBe(201);

    const dealActivity = await request(testApp)
      .post("/api/crm/activities")
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({ subjectType: "deal", subjectId: deal.id, type: "MESSAGE", body: "negotiating" });
    expect(dealActivity.status).toBe(201);

    const list = await request(testApp)
      .get("/api/crm/activities")
      .query({ subjectType: "deal", subjectId: deal.id })
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth);
    expect(list.body.data).toHaveLength(1);

    const deleted = await request(testApp)
      .delete(`/api/crm/activities/${dealActivity.body.data.id}`)
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth);
    expect(deleted.status).toBe(200);

    const missing = await request(testApp)
      .delete(`/api/crm/activities/${randomUUID()}`)
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth);
    expect(missing.status).toBe(404);

    const dealTimeline = await request(testApp)
      .get("/api/crm/timeline")
      .query({ subjectType: "deal", subjectId: deal.id })
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth);
    expect(dealTimeline.status).toBe(200);
    expect(dealTimeline.body.data.partial).toBe(false);
  });
});

describe("CRM contact timeline", () => {
  it("logs against a contact and shows the orders of their linked account", async () => {
    const { organization, customer, order, host, auth } = await seedActivitiesTenant();
    const contact = await prisma.contact.create({
      data: { organizationId: organization.id, name: "Linked Contact", linkedUserId: customer.id },
    });

    const logged = await request(testApp)
      .post("/api/crm/activities")
      .set("Host", host)
      .set("Authorization", auth)
      .send({
        subjectType: "contact",
        subjectId: contact.id,
        type: "CALL",
        body: "Called about a bulk order",
      });
    expect(logged.status).toBe(201);

    const timeline = await request(testApp)
      .get("/api/crm/timeline")
      .query({ subjectType: "contact", subjectId: contact.id })
      .set("Host", host)
      .set("Authorization", auth);

    expect(timeline.status).toBe(200);
    const { entries } = timeline.body.data;
    expect(entries.map((entry: { kind: string }) => entry.kind).sort()).toEqual([
      "activity",
      "order",
    ]);
    expect(entries.find((entry: { kind: string }) => entry.kind === "order").orderId).toBe(
      order.id,
    );
  });

  it("keeps a contact's notes off the timeline of the customer they are linked to", async () => {
    const { organization, customer, host, auth } = await seedActivitiesTenant();
    const contact = await prisma.contact.create({
      data: { organizationId: organization.id, name: "Linked Contact", linkedUserId: customer.id },
    });
    await prisma.crmActivity.create({
      data: {
        organizationId: organization.id,
        type: "NOTE",
        body: "Contact only note",
        contactId: contact.id,
      },
    });

    const timeline = await request(testApp)
      .get("/api/crm/timeline")
      .query({ subjectType: "customer", subjectId: customer.id })
      .set("Host", host)
      .set("Authorization", auth);

    expect(timeline.body.data.entries.map((entry: { kind: string }) => entry.kind)).toEqual([
      "order",
    ]);
  });

  it("rejects another tenant's contact and removes notes with the contact", async () => {
    const owner = await seedActivitiesTenant();
    const stranger = await seedActivitiesTenant();
    const contact = await prisma.contact.create({
      data: { organizationId: owner.organization.id, name: "Private Contact" },
    });
    const activity = await prisma.crmActivity.create({
      data: {
        organizationId: owner.organization.id,
        type: "NOTE",
        body: "Note",
        contactId: contact.id,
      },
    });

    const crossTenant = await request(testApp)
      .get("/api/crm/timeline")
      .query({ subjectType: "contact", subjectId: contact.id })
      .set("Host", stranger.host)
      .set("Authorization", stranger.auth);
    expect(crossTenant.status).toBe(404);

    await prisma.contact.delete({ where: { id: contact.id } });
    expect(await prisma.crmActivity.findUnique({ where: { id: activity.id } })).toBeNull();
  });
});

const addMember = async (
  organizationId: string,
  memberName: string,
  {
    permissionKeys = [],
    status = "ACTIVE",
  }: { permissionKeys?: string[]; status?: "ACTIVE" | "DEACTIVATED" } = {},
) => {
  const user = await createUser(memberName, UserRole.CUSTOMER);
  const role = await prisma.role.create({
    data: {
      organizationId,
      name: `Role ${randomUUID().slice(0, 8)}`,
      permissions: {
        create: permissionKeys.map((key) => ({ permission: { connect: { key } } })),
      },
    },
  });
  const membership = await prisma.membership.create({
    data: { organizationId, userId: user.id, roleId: role.id, status },
  });
  return { membership, auth: authHeaderFor(user.id) };
};

describe("CRM task assignees", () => {
  const listAssignees = (host: string, auth: string) =>
    request(testApp).get("/api/crm/tasks/assignees").set("Host", host).set("Authorization", auth);

  it("gives a role that can add tasks the names of active teammates and nothing else", async () => {
    const { organization, membership, host } = await seedActivitiesTenant();
    await seedActivitiesTenant();
    const manager = await addMember(organization.id, "Task Manager", {
      permissionKeys: ["tasks:write"],
    });
    await addMember(organization.id, "Former Member", { status: "DEACTIVATED" });

    const response = await listAssignees(host, manager.auth);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([
      { id: membership.id, userName: "Activity Staff" },
      { id: manager.membership.id, userName: "Task Manager" },
    ]);
  });

  it("refuses a role that can only read tasks", async () => {
    const { organization, host } = await seedActivitiesTenant();
    const viewer = await addMember(organization.id, "Task Viewer", {
      permissionKeys: ["tasks:read"],
    });

    const response = await listAssignees(host, viewer.auth);

    expect(response.status).toBe(403);
  });
});

describe("CRM tasks", () => {
  it("creates a task, completes it, and stamps completedAt", async () => {
    const tenant = await seedActivitiesTenant();

    const created = await request(testApp)
      .post("/api/crm/tasks")
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({
        title: "Follow up on restock",
        assigneeMembershipId: tenant.membership.id,
        subjectType: "customer",
        subjectId: tenant.customer.id,
      });
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe("OPEN");
    expect(created.body.data.assigneeName).toBe("Activity Staff");

    const done = await request(testApp)
      .patch(`/api/crm/tasks/${created.body.data.id}`)
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({ status: "DONE" });
    expect(done.status).toBe(200);
    expect(done.body.data.status).toBe("DONE");
    expect(done.body.data.completedAt).not.toBeNull();

    const openOnly = await request(testApp)
      .get("/api/crm/tasks")
      .query({ status: "OPEN" })
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth);
    expect(openOnly.body.data).toEqual([]);
  });

  it("filters tasks by due date for the overdue, today and upcoming chips", async () => {
    const tenant = await seedActivitiesTenant();
    const dueOn = (title: string, dueAt: Date) =>
      prisma.crmTask.create({
        data: {
          organizationId: tenant.organization.id,
          title,
          dueAt,
          assigneeMembershipId: tenant.membership.id,
        },
      });
    await dueOn("Last week", addDays(new Date(), -7));
    await dueOn("Next week", addDays(new Date(), 7));

    const overdue = await request(testApp)
      .get("/api/crm/tasks")
      .query({ status: "OPEN", dueTo: new Date().toISOString() })
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth);
    expect(overdue.body.data.map(({ title }: { title: string }) => title)).toEqual(["Last week"]);

    const upcoming = await request(testApp)
      .get("/api/crm/tasks")
      .query({ status: "OPEN", dueFrom: new Date().toISOString() })
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth);
    expect(upcoming.body.data.map(({ title }: { title: string }) => title)).toEqual(["Next week"]);
  });

  it("searches tasks by title or teammate and counts each due group for the same search", async () => {
    const tenant = await seedActivitiesTenant();
    const otherTenant = await seedActivitiesTenant();
    const teammate = await addMember(tenant.organization.id, "Restock Helper");
    const now = new Date();
    const createTask = (
      title: string,
      dueAt: Date,
      overrides: { organizationId?: string; assigneeMembershipId?: string; status?: "DONE" } = {},
    ) =>
      prisma.crmTask.create({
        data: {
          organizationId: tenant.organization.id,
          assigneeMembershipId: tenant.membership.id,
          title,
          dueAt,
          ...overrides,
        },
      });
    await createTask("Restock call", addDays(now, -7));
    await createTask("Finished restock", addDays(now, -7), { status: "DONE" });
    await createTask("Send samples", addDays(now, 7), {
      assigneeMembershipId: teammate.membership.id,
    });
    await createTask("Pay invoice", addDays(now, 7));
    await createTask("Restock elsewhere", addDays(now, 7), {
      organizationId: otherTenant.organization.id,
      assigneeMembershipId: otherTenant.membership.id,
    });
    const getAsStaff = (path: string, query: Record<string, string>) =>
      request(testApp)
        .get(path)
        .query(query)
        .set("Host", tenant.host)
        .set("Authorization", tenant.auth);
    const dayBounds = {
      todayStart: startOfDay(now).toISOString(),
      todayEnd: endOfDay(now).toISOString(),
    };

    const found = await getAsStaff("/api/crm/tasks", { q: "RESTOCK" });
    const counts = await getAsStaff("/api/crm/tasks/counts", { q: "restock", ...dayBounds });
    const helperCounts = await getAsStaff("/api/crm/tasks/counts", {
      assigneeMembershipId: teammate.membership.id,
      ...dayBounds,
    });
    const reversedDay = await getAsStaff("/api/crm/tasks/counts", {
      todayStart: dayBounds.todayEnd,
      todayEnd: dayBounds.todayStart,
    });

    expect(found.body.data.map(({ title }: { title: string }) => title).sort()).toEqual([
      "Finished restock",
      "Restock call",
      "Send samples",
    ]);
    expect(counts.body.data).toEqual({ all: 3, overdue: 1, today: 0, upcoming: 1 });
    expect(helperCounts.body.data).toEqual({ all: 1, overdue: 0, today: 0, upcoming: 1 });
    expect(reversedDay.status).toBe(422);
  });

  it("rejects a task assigned to someone outside the organization", async () => {
    const tenant = await seedActivitiesTenant();
    const otherOrg = await seedActivitiesTenant();

    const response = await request(testApp)
      .post("/api/crm/tasks")
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({ title: "bad", assigneeMembershipId: otherOrg.membership.id });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("MEMBERSHIP_NOT_FOUND");
  });

  it("creates a subjectless task, reopens it, filters, and deletes it", async () => {
    const tenant = await seedActivitiesTenant();

    const created = await request(testApp)
      .post("/api/crm/tasks")
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({
        title: "Internal cleanup",
        assigneeMembershipId: tenant.membership.id,
        dueAt: addDays(new Date(), 1).toISOString(),
      });
    expect(created.status).toBe(201);
    expect(created.body.data.partnerCreatorId).toBeNull();

    await request(testApp)
      .patch(`/api/crm/tasks/${created.body.data.id}`)
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({ status: "DONE" });
    const reopened = await request(testApp)
      .patch(`/api/crm/tasks/${created.body.data.id}`)
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth)
      .send({ status: "OPEN" });
    expect(reopened.body.data.completedAt).toBeNull();

    const mine = await request(testApp)
      .get("/api/crm/tasks")
      .query({ assigneeMembershipId: tenant.membership.id })
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth);
    expect(mine.body.data).toHaveLength(1);

    const deleted = await request(testApp)
      .delete(`/api/crm/tasks/${created.body.data.id}`)
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth);
    expect(deleted.status).toBe(200);

    const missing = await request(testApp)
      .delete(`/api/crm/tasks/${randomUUID()}`)
      .set("Host", tenant.host)
      .set("Authorization", tenant.auth);
    expect(missing.status).toBe(404);
  });

  it("keeps tasks isolated between tenants", async () => {
    const tenantA = await seedActivitiesTenant();
    const tenantB = await seedActivitiesTenant();

    const created = await request(testApp)
      .post("/api/crm/tasks")
      .set("Host", tenantA.host)
      .set("Authorization", tenantA.auth)
      .send({ title: "A task", assigneeMembershipId: tenantA.membership.id });

    const crossPatch = await request(testApp)
      .patch(`/api/crm/tasks/${created.body.data.id}`)
      .set("Host", tenantB.host)
      .set("Authorization", tenantB.auth)
      .send({ status: "DONE" });
    expect(crossPatch.status).toBe(404);

    const listB = await request(testApp)
      .get("/api/crm/tasks")
      .set("Host", tenantB.host)
      .set("Authorization", tenantB.auth);
    expect(listB.body.data).toEqual([]);
  });
});
