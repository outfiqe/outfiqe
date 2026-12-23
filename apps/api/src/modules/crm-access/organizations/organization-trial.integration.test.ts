import { randomUUID } from "node:crypto";

import { addDays } from "date-fns/addDays";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { eventBus } from "#events/event-bus.js";
import {
  addMembership,
  authHeaderFor,
  createBrand,
  createBrandOwner,
  createCustomerUser,
  createPlatformStaffUser,
  createStaffUser,
  makeSuperAdmin,
  seedOrganization,
} from "#test/integration/crm-access-fixtures.js";
import { grantLimitedPlatformStaffMembership } from "#test/integration/crm-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

import { runCrmTrialExpirySweep } from "./organization-trial.jobs.js";

const { sendEmailMock } = vi.hoisted(() => ({ sendEmailMock: vi.fn() }));

vi.mock("#lib/email.utils.js", () => ({ sendEmail: sendEmailMock }));

beforeEach(() => {
  sendEmailMock.mockReset();
  sendEmailMock.mockResolvedValue(true);
  vi.spyOn(eventBus, "publish").mockResolvedValue(undefined);
});

const DAY_COUNT = 30;
const STAFF_SEAT_COUNT = 3;

const seedBrandWorkspace = async () => {
  const { organization, adminRole, memberRole } = await seedOrganization();
  const brand = await createBrand("Trial Brand");
  const brandOwner = await createBrandOwner(brand.id);
  const ownerMembership = await addMembership(organization.id, brandOwner.id, adminRole.id);
  await makeSuperAdmin(organization.id, ownerMembership.id);
  const linkedOrganization = await prisma.organization.update({
    where: { id: organization.id },
    data: { linkedBrandId: brand.id },
  });
  return { organization: linkedOrganization, adminRole, memberRole, brandOwner, ownerMembership };
};

const addStaffMemberJoinedDaysAgo = async (
  organizationId: string,
  roleId: string,
  name: string,
  joinedDaysAgo: number,
) => {
  const user = await createStaffUser(name);
  const membership = await addMembership(organizationId, user.id, roleId);
  await prisma.membership.update({
    where: { id: membership.id },
    data: { createdAt: addDays(new Date(), -joinedDaysAgo) },
  });
  return { user, membership };
};

const grantTrial = (
  organizationId: string,
  actorUserId: string,
  body: Record<string, unknown> = { days: DAY_COUNT, staffSeats: STAFF_SEAT_COUNT },
) =>
  request(testApp)
    .post(`/api/crm/organizations/${organizationId}/trial`)
    .set("Authorization", authHeaderFor(actorUserId))
    .send(body);

const endTrial = (organizationId: string, actorUserId: string) =>
  request(testApp)
    .delete(`/api/crm/organizations/${organizationId}/trial`)
    .set("Authorization", authHeaderFor(actorUserId));

const expireTrial = (organizationId: string) =>
  prisma.organization.update({
    where: { id: organizationId },
    data: { trialEndsAt: addDays(new Date(), -1) },
  });

describe("POST /api/crm/organizations/:organizationId/trial", () => {
  it("gives a brand workspace a trial, emails its owner and writes a platform audit entry", async () => {
    const admin = await createPlatformStaffUser("Trial Admin");
    const { organization, brandOwner } = await seedBrandWorkspace();

    const response = await grantTrial(organization.id, admin.id);

    expect(response.status).toBe(200);
    expect(response.body.data.trialStaffSeats).toBe(STAFF_SEAT_COUNT);

    const stored = await prisma.organization.findUniqueOrThrow({ where: { id: organization.id } });
    expect(stored.trialEndsAt).not.toBeNull();
    expect(stored.trialEndsAt?.getTime()).toBeGreaterThan(
      addDays(new Date(), DAY_COUNT - 1).getTime(),
    );
    expect(stored.trialGrantedById).toBe(admin.id);
    expect(stored.trialGrantedAt).not.toBeNull();

    expect(sendEmailMock).toHaveBeenCalledWith(expect.objectContaining({ to: brandOwner.email }));

    const auditEntry = await prisma.platformAuditLog.findFirstOrThrow({
      where: { organizationId: organization.id, action: "workspace-trial.granted" },
    });
    expect(auditEntry.actorUserId).toBe(admin.id);
    expect(auditEntry.metadata).toMatchObject({
      previousTrialEndsAt: null,
      days: DAY_COUNT,
      staffSeats: STAFF_SEAT_COUNT,
    });
  });

  it("defaults to one staff seat", async () => {
    const admin = await createPlatformStaffUser("Default Seat Admin");
    const { organization } = await seedBrandWorkspace();

    const response = await grantTrial(organization.id, admin.id, { days: DAY_COUNT });

    expect(response.status).toBe(200);
    expect(response.body.data.trialStaffSeats).toBe(1);
  });

  it("still gives the trial when the email cannot be sent", async () => {
    const admin = await createPlatformStaffUser("Email Failure Admin");
    const { organization } = await seedBrandWorkspace();
    sendEmailMock.mockRejectedValue(new Error("provider down"));

    const response = await grantTrial(organization.id, admin.id);

    expect(response.status).toBe(200);
  });

  it("refuses a second trial for the same workspace", async () => {
    const admin = await createPlatformStaffUser("Second Trial Admin");
    const { organization } = await seedBrandWorkspace();
    await grantTrial(organization.id, admin.id);

    const response = await grantTrial(organization.id, admin.id);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("TRIAL_ALREADY_GIVEN");
  });

  it("refuses a workspace whose earlier trial has already ended", async () => {
    const admin = await createPlatformStaffUser("Ended Trial Admin");
    const { organization } = await seedBrandWorkspace();
    await expireTrial(organization.id);

    const response = await grantTrial(organization.id, admin.id);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("TRIAL_ALREADY_GIVEN");
  });

  it("refuses a workspace that has a subscription", async () => {
    const admin = await createPlatformStaffUser("Subscribed Admin");
    const { organization } = await seedBrandWorkspace();
    await prisma.subscription.create({
      data: {
        organizationId: organization.id,
        plan: "starter",
        seats: 2,
        status: "ACTIVE",
        currentPeriodEnd: addDays(new Date(), 30),
      },
    });

    const response = await grantTrial(organization.id, admin.id);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("WORKSPACE_HAS_SUBSCRIPTION");
  });

  it("refuses an organization that is not linked to a brand", async () => {
    const admin = await createPlatformStaffUser("Unlinked Admin");
    const { organization } = await seedOrganization();

    const response = await grantTrial(organization.id, admin.id);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("NOT_BRAND_WORKSPACE");
  });

  it("refuses the platform organization", async () => {
    const admin = await createPlatformStaffUser("Platform Org Admin");
    const platformOrganization = await prisma.organization.findFirstOrThrow({
      where: { isPlatformOrg: true },
    });

    const response = await grantTrial(platformOrganization.id, admin.id);

    expect(response.status).toBe(404);
  });

  it("reports a workspace that does not exist", async () => {
    const admin = await createPlatformStaffUser("Missing Workspace Admin");

    const response = await grantTrial(randomUUID(), admin.id);

    expect(response.status).toBe(404);
  });

  it("gives only one of two simultaneous grants the trial", async () => {
    const firstAdmin = await createPlatformStaffUser("Racing Admin One");
    const secondAdmin = await createPlatformStaffUser("Racing Admin Two");
    const { organization } = await seedBrandWorkspace();

    const responses = await Promise.all([
      grantTrial(organization.id, firstAdmin.id),
      grantTrial(organization.id, secondAdmin.id, { days: 90, staffSeats: 10 }),
    ]);

    const statuses = responses.map(({ status }) => status).sort();
    expect(statuses).toEqual([200, 409]);
    const auditEntries = await prisma.platformAuditLog.count({
      where: { organizationId: organization.id, action: "workspace-trial.granted" },
    });
    expect(auditEntries).toBe(1);
  });

  it("rejects a trial length or seat count outside the bounds", async () => {
    const admin = await createPlatformStaffUser("Bounds Admin");
    const { organization } = await seedBrandWorkspace();

    const responses = await Promise.all([
      grantTrial(organization.id, admin.id, { days: 0 }),
      grantTrial(organization.id, admin.id, { days: 366 }),
      grantTrial(organization.id, admin.id, { days: 30, staffSeats: 0 }),
      grantTrial(organization.id, admin.id, { days: 30, staffSeats: 51 }),
      grantTrial(organization.id, admin.id, { days: 1.5 }),
    ]);

    expect(responses.map(({ status }) => status)).toEqual(
      responses.map(() => HTTP_STATUS.UNPROCESSABLE_ENTITY),
    );
    const stored = await prisma.organization.findUniqueOrThrow({ where: { id: organization.id } });
    expect(stored.trialEndsAt).toBeNull();
  });

  it("blocks a platform staffer without platform:organizations:manage", async () => {
    const staff = await createStaffUser("No Manage Permission");
    await grantLimitedPlatformStaffMembership(staff.id);
    const { organization } = await seedBrandWorkspace();

    const response = await grantTrial(organization.id, staff.id);

    expect(response.status).toBe(403);
    const stored = await prisma.organization.findUniqueOrThrow({ where: { id: organization.id } });
    expect(stored.trialEndsAt).toBeNull();
  });

  it("lets a trial's staff seats admit more invites than the free tier", async () => {
    const admin = await createPlatformStaffUser("Seats Admin");
    const { organization, memberRole, brandOwner } = await seedBrandWorkspace();
    await addStaffMemberJoinedDaysAgo(organization.id, memberRole.id, "Existing Staff", 5);
    const invitee = await createCustomerUser("Invited During Trial");
    const inviteFromOwner = (email: string) =>
      request(testApp)
        .post("/api/crm/invites")
        .set("Host", `${organization.subdomain}.localhost`)
        .set("Authorization", authHeaderFor(brandOwner.id))
        .send({ email, roleId: memberRole.id });

    const refusedOnFreeTier = await inviteFromOwner(invitee.email);
    expect(refusedOnFreeTier.status).toBe(409);
    expect(refusedOnFreeTier.body.code).toBe("SEAT_LIMIT_REACHED");

    await grantTrial(organization.id, admin.id);
    const allowedOnTrial = await inviteFromOwner(invitee.email);

    expect(allowedOnTrial.status).toBe(201);
  });
});

describe("DELETE /api/crm/organizations/:organizationId/trial", () => {
  it("ends a running trial now, pauses the newest extra staff and emails the owner who was paused", async () => {
    const admin = await createPlatformStaffUser("Ending Admin");
    const { organization, memberRole, brandOwner } = await seedBrandWorkspace();
    await grantTrial(organization.id, admin.id);
    sendEmailMock.mockClear();
    const oldest = await addStaffMemberJoinedDaysAgo(organization.id, memberRole.id, "Oldest", 30);
    const middle = await addStaffMemberJoinedDaysAgo(organization.id, memberRole.id, "Middle", 20);
    const newest = await addStaffMemberJoinedDaysAgo(organization.id, memberRole.id, "Newest", 10);

    const response = await endTrial(organization.id, admin.id);

    expect(response.status).toBe(200);
    const stored = await prisma.organization.findUniqueOrThrow({ where: { id: organization.id } });
    expect(stored.trialEndsAt?.getTime()).toBeLessThanOrEqual(Date.now());
    expect(stored.trialEndedEarlyAt).not.toBeNull();

    const statuses = await prisma.membership.findMany({
      where: { id: { in: [oldest.membership.id, middle.membership.id, newest.membership.id] } },
      select: { id: true, status: true },
    });
    const statusById = new Map(statuses.map(({ id, status }) => [id, status]));
    expect(statusById.get(oldest.membership.id)).toBe("ACTIVE");
    expect(statusById.get(middle.membership.id)).toBe("DEACTIVATED");
    expect(statusById.get(newest.membership.id)).toBe("DEACTIVATED");

    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect(sendEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: brandOwner.email,
        body: expect.stringContaining("Newest"),
      }),
    );

    const auditEntry = await prisma.platformAuditLog.findFirstOrThrow({
      where: { organizationId: organization.id, action: "workspace-trial.ended" },
    });
    expect(auditEntry.metadata).toMatchObject({ pausedMemberCount: 2 });
  });

  it("revokes pending invites beyond the free seats when the trial ends", async () => {
    const admin = await createPlatformStaffUser("Invite Trim Admin");
    const { organization, memberRole, brandOwner } = await seedBrandWorkspace();
    await grantTrial(organization.id, admin.id);
    await prisma.organizationInvite.createMany({
      data: ["a", "b"].map((label) => ({
        organizationId: organization.id,
        email: `${label}-${randomUUID()}@outfiqe.test`,
        roleId: memberRole.id,
        tokenHash: randomUUID(),
        expiresAt: addDays(new Date(), 7),
        invitedById: brandOwner.id,
      })),
    });

    await endTrial(organization.id, admin.id);

    const stillPending = await prisma.organizationInvite.count({
      where: { organizationId: organization.id, revokedAt: null },
    });
    expect(stillPending).toBe(1);
  });

  it("never pauses the owner", async () => {
    const admin = await createPlatformStaffUser("Owner Safe Admin");
    const { organization, ownerMembership } = await seedBrandWorkspace();
    await grantTrial(organization.id, admin.id);

    await endTrial(organization.id, admin.id);

    const owner = await prisma.membership.findUniqueOrThrow({ where: { id: ownerMembership.id } });
    expect(owner.status).toBe("ACTIVE");
  });

  it("refuses when no trial is running", async () => {
    const admin = await createPlatformStaffUser("No Trial Admin");
    const { organization } = await seedBrandWorkspace();

    const response = await endTrial(organization.id, admin.id);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("NO_RUNNING_TRIAL");
  });

  it("refuses a trial that has already expired", async () => {
    const admin = await createPlatformStaffUser("Expired Trial Admin");
    const { organization } = await seedBrandWorkspace();
    await expireTrial(organization.id);

    const response = await endTrial(organization.id, admin.id);

    expect(response.status).toBe(409);
  });

  it("blocks a platform staffer without platform:organizations:manage", async () => {
    const admin = await createPlatformStaffUser("Granting Admin");
    const staff = await createStaffUser("No Manage Permission Either");
    await grantLimitedPlatformStaffMembership(staff.id);
    const { organization } = await seedBrandWorkspace();
    await grantTrial(organization.id, admin.id);

    const response = await endTrial(organization.id, staff.id);

    expect(response.status).toBe(403);
    const stored = await prisma.organization.findUniqueOrThrow({ where: { id: organization.id } });
    expect(stored.trialEndedEarlyAt).toBeNull();
  });
});

describe("runCrmTrialExpirySweep", () => {
  it("pauses the newest staff beyond the free seat once a granted trial has expired", async () => {
    const admin = await createPlatformStaffUser("Sweep Admin");
    const { organization, memberRole, brandOwner } = await seedBrandWorkspace();
    await grantTrial(organization.id, admin.id);
    const oldest = await addStaffMemberJoinedDaysAgo(organization.id, memberRole.id, "Kept", 30);
    const newest = await addStaffMemberJoinedDaysAgo(organization.id, memberRole.id, "Paused", 1);
    await expireTrial(organization.id);
    sendEmailMock.mockClear();

    const outcome = await runCrmTrialExpirySweep();

    expect(outcome.workspacesTrimmed).toBeGreaterThanOrEqual(1);
    const [keptMembership, pausedMembership] = await Promise.all([
      prisma.membership.findUniqueOrThrow({ where: { id: oldest.membership.id } }),
      prisma.membership.findUniqueOrThrow({ where: { id: newest.membership.id } }),
    ]);
    expect(keptMembership.status).toBe("ACTIVE");
    expect(pausedMembership.status).toBe("DEACTIVATED");
    expect(sendEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({ to: brandOwner.email, body: expect.stringContaining("Paused") }),
    );
  });

  it("is idempotent: a second run pauses nobody and sends nothing", async () => {
    const admin = await createPlatformStaffUser("Idempotent Admin");
    const { organization, memberRole } = await seedBrandWorkspace();
    await grantTrial(organization.id, admin.id);
    await addStaffMemberJoinedDaysAgo(organization.id, memberRole.id, "First", 30);
    await addStaffMemberJoinedDaysAgo(organization.id, memberRole.id, "Second", 1);
    await expireTrial(organization.id);
    await runCrmTrialExpirySweep();
    sendEmailMock.mockClear();

    await runCrmTrialExpirySweep();

    expect(sendEmailMock).not.toHaveBeenCalled();
    const stillActive = await prisma.membership.count({
      where: { organizationId: organization.id, status: "ACTIVE" },
    });
    expect(stillActive).toBe(2);
  });

  it("leaves a workspace alone while its trial is still running", async () => {
    const admin = await createPlatformStaffUser("Running Admin");
    const { organization, memberRole } = await seedBrandWorkspace();
    await grantTrial(organization.id, admin.id);
    await addStaffMemberJoinedDaysAgo(organization.id, memberRole.id, "One", 30);
    const second = await addStaffMemberJoinedDaysAgo(organization.id, memberRole.id, "Two", 1);

    await runCrmTrialExpirySweep();

    const membership = await prisma.membership.findUniqueOrThrow({
      where: { id: second.membership.id },
    });
    expect(membership.status).toBe("ACTIVE");
  });

  it("leaves a workspace with a subscription alone", async () => {
    const admin = await createPlatformStaffUser("Subscribed Sweep Admin");
    const { organization, memberRole } = await seedBrandWorkspace();
    await grantTrial(organization.id, admin.id);
    await addStaffMemberJoinedDaysAgo(organization.id, memberRole.id, "One", 30);
    const second = await addStaffMemberJoinedDaysAgo(organization.id, memberRole.id, "Two", 1);
    await prisma.subscription.create({
      data: {
        organizationId: organization.id,
        plan: "starter",
        seats: 5,
        status: "ACTIVE",
        currentPeriodEnd: addDays(new Date(), 30),
      },
    });
    await expireTrial(organization.id);

    await runCrmTrialExpirySweep();

    const membership = await prisma.membership.findUniqueOrThrow({
      where: { id: second.membership.id },
    });
    expect(membership.status).toBe("ACTIVE");
  });

  it("trims a workspace that started checkout but never paid", async () => {
    const admin = await createPlatformStaffUser("Unpaid Checkout Sweep Admin");
    const { organization, memberRole } = await seedBrandWorkspace();
    await grantTrial(organization.id, admin.id);
    await addStaffMemberJoinedDaysAgo(organization.id, memberRole.id, "One", 30);
    const second = await addStaffMemberJoinedDaysAgo(organization.id, memberRole.id, "Two", 1);
    await prisma.subscription.create({
      data: {
        organizationId: organization.id,
        plan: "growth",
        seats: 50,
        status: "TRIALING",
        currentPeriodEnd: addDays(new Date(), 30),
      },
    });
    await expireTrial(organization.id);

    await runCrmTrialExpirySweep();

    const membership = await prisma.membership.findUniqueOrThrow({
      where: { id: second.membership.id },
    });
    expect(membership.status).toBe("DEACTIVATED");
  });

  it("lets the owner reactivate a paused member only while a seat is free", async () => {
    const admin = await createPlatformStaffUser("Reactivation Admin");
    const { organization, memberRole, brandOwner } = await seedBrandWorkspace();
    await grantTrial(organization.id, admin.id);
    await addStaffMemberJoinedDaysAgo(organization.id, memberRole.id, "Kept", 30);
    const paused = await addStaffMemberJoinedDaysAgo(organization.id, memberRole.id, "Paused", 1);
    await expireTrial(organization.id);
    await runCrmTrialExpirySweep();

    const response = await request(testApp)
      .patch(`/api/crm/members/${paused.membership.id}`)
      .set("Host", `${organization.subdomain}.localhost`)
      .set("Authorization", authHeaderFor(brandOwner.id))
      .send({ status: "ACTIVE" });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("SEAT_LIMIT_REACHED");
  });
});
