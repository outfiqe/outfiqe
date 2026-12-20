import { beforeEach, describe, expect, it, vi } from "vitest";

import type { OrganizationListItem, OrganizationRecord } from "../crm-access.types.js";

const ORGANIZATION_ID = "org-1";
const ADMIN_USER_ID = "admin-1";

const mocks = vi.hoisted(() => ({
  grantTrialIfNeverGiven: vi.fn(),
  endRunningTrial: vi.fn(),
  findBrandWorkspaceStatus: vi.fn(),
  trimToFreeTierSeats: vi.fn(),
  findOrganizationListItem: vi.fn(),
  findOwnerUserId: vi.fn(),
  findUserById: vi.fn(),
  sendEmail: vi.fn(),
  publishEvent: vi.fn(),
  logError: vi.fn(),
}));

vi.mock("#config/env.config.js", () => ({
  env: {
    ADMIN_URL: "https://admin.outfiqe.test",
    FRONTEND_URL: "https://outfiqe.test",
    TENANT_BASE_DOMAIN: "outfiqe.test",
  },
}));
vi.mock("#lib/winston.utils.js", () => ({ default: { error: mocks.logError } }));
vi.mock("#lib/email.utils.js", () => ({ sendEmail: mocks.sendEmail }));
vi.mock("#events/event-bus.js", () => ({
  DomainEvents: { CRM_MEMBERSHIP_ENDED: "crm.membership.ended" },
  eventBus: { publish: mocks.publishEvent },
}));
vi.mock("#modules/brands/brand.repository.js", () => ({
  brandRepository: { findOwnerUserId: mocks.findOwnerUserId },
}));
vi.mock("#modules/users/user.repository.js", () => ({
  userRepository: { findById: mocks.findUserById },
}));
vi.mock("./organization.repository.js", () => ({
  crmOrganizationRepository: { findOrganizationListItem: mocks.findOrganizationListItem },
}));
vi.mock("./organization-trial.repository.js", () => ({
  crmOrganizationTrialRepository: {
    grantTrialIfNeverGiven: mocks.grantTrialIfNeverGiven,
    endRunningTrial: mocks.endRunningTrial,
    findBrandWorkspaceStatus: mocks.findBrandWorkspaceStatus,
    trimToFreeTierSeats: mocks.trimToFreeTierSeats,
  },
}));

const { crmOrganizationTrialService } = await import("./organization-trial.service.js");

const brandWorkspace: OrganizationRecord & { hasSubscription: boolean } = {
  id: ORGANIZATION_ID,
  name: "Aamo Studio",
  subdomain: "aamo",
  isPlatformOrg: false,
  plan: "trial",
  trialEndsAt: null,
  trialStaffSeats: null,
  trialGrantedAt: null,
  trialEndedEarlyAt: null,
  superAdminMembershipId: "membership-1",
  linkedBrandId: "brand-1",
  createdAt: new Date("2026-12-01T00:00:00Z"),
  updatedAt: new Date("2026-12-01T00:00:00Z"),
  hasSubscription: false,
};

const organizationListItem: OrganizationListItem = {
  ...brandWorkspace,
  linkedBrandName: "Aamo",
  memberCount: 1,
  ownerName: "Owner",
  subscriptionStatus: null,
  lastCrmActivityAt: null,
  ownerHandoff: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.findBrandWorkspaceStatus.mockResolvedValue(brandWorkspace);
  mocks.findOrganizationListItem.mockResolvedValue(organizationListItem);
  mocks.findOwnerUserId.mockResolvedValue("owner-1");
  mocks.findUserById.mockResolvedValue({ email: "owner@aamo.test" });
  mocks.sendEmail.mockResolvedValue(true);
  mocks.publishEvent.mockResolvedValue(undefined);
});

describe("grantWorkspaceTrial", () => {
  it("grants the trial and emails the brand owner", async () => {
    mocks.grantTrialIfNeverGiven.mockResolvedValue(true);

    const { organization } = await crmOrganizationTrialService.grantWorkspaceTrial(
      ORGANIZATION_ID,
      { days: 30, staffSeats: 3 },
      ADMIN_USER_ID,
    );

    expect(organization).toBe(organizationListItem);
    expect(mocks.grantTrialIfNeverGiven).toHaveBeenCalledWith(
      ORGANIZATION_ID,
      expect.objectContaining({ staffSeats: 3, grantedById: ADMIN_USER_ID }),
    );
    expect(mocks.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: "owner@aamo.test" }),
    );
  });

  it("still succeeds when the email cannot be sent", async () => {
    mocks.grantTrialIfNeverGiven.mockResolvedValue(true);
    mocks.sendEmail.mockRejectedValue(new Error("provider down"));

    await expect(
      crmOrganizationTrialService.grantWorkspaceTrial(
        ORGANIZATION_ID,
        { days: 30, staffSeats: 1 },
        ADMIN_USER_ID,
      ),
    ).resolves.toBeDefined();
    expect(mocks.logError).toHaveBeenCalled();
  });

  it("refuses a workspace that has already had a trial", async () => {
    mocks.grantTrialIfNeverGiven.mockResolvedValue(false);
    mocks.findBrandWorkspaceStatus.mockResolvedValue({
      ...brandWorkspace,
      trialEndsAt: new Date(),
    });

    await expect(
      crmOrganizationTrialService.grantWorkspaceTrial(
        ORGANIZATION_ID,
        { days: 30, staffSeats: 1 },
        ADMIN_USER_ID,
      ),
    ).rejects.toMatchObject({ code: "TRIAL_ALREADY_GIVEN" });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("refuses a workspace that has a subscription", async () => {
    mocks.grantTrialIfNeverGiven.mockResolvedValue(false);
    mocks.findBrandWorkspaceStatus.mockResolvedValue({ ...brandWorkspace, hasSubscription: true });

    await expect(
      crmOrganizationTrialService.grantWorkspaceTrial(
        ORGANIZATION_ID,
        { days: 30, staffSeats: 1 },
        ADMIN_USER_ID,
      ),
    ).rejects.toMatchObject({ code: "WORKSPACE_HAS_SUBSCRIPTION" });
  });

  it("refuses an organization that is not linked to a brand", async () => {
    mocks.grantTrialIfNeverGiven.mockResolvedValue(false);
    mocks.findBrandWorkspaceStatus.mockResolvedValue({ ...brandWorkspace, linkedBrandId: null });

    await expect(
      crmOrganizationTrialService.grantWorkspaceTrial(
        ORGANIZATION_ID,
        { days: 30, staffSeats: 1 },
        ADMIN_USER_ID,
      ),
    ).rejects.toMatchObject({ code: "NOT_BRAND_WORKSPACE" });
  });

  it("reports a workspace that does not exist", async () => {
    mocks.grantTrialIfNeverGiven.mockResolvedValue(false);
    mocks.findBrandWorkspaceStatus.mockResolvedValue(null);

    await expect(
      crmOrganizationTrialService.grantWorkspaceTrial(
        ORGANIZATION_ID,
        { days: 30, staffSeats: 1 },
        ADMIN_USER_ID,
      ),
    ).rejects.toMatchObject({ code: "ORGANIZATION_NOT_FOUND" });
  });
});

describe("endWorkspaceTrial", () => {
  const runningTrialEndsAt = new Date("2027-01-10T00:00:00Z");

  it("ends the trial and returns the workspace to the free tier", async () => {
    mocks.findBrandWorkspaceStatus.mockResolvedValue({
      ...brandWorkspace,
      trialEndsAt: runningTrialEndsAt,
    });
    mocks.endRunningTrial.mockResolvedValue(true);
    mocks.trimToFreeTierSeats.mockResolvedValue({ pausedMembers: [], revokedInviteCount: 0 });

    const outcome = await crmOrganizationTrialService.endWorkspaceTrial(ORGANIZATION_ID);

    expect(outcome.previousTrialEndsAt).toBe(runningTrialEndsAt);
    expect(mocks.trimToFreeTierSeats).toHaveBeenCalledWith(ORGANIZATION_ID);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("refuses when no trial is running", async () => {
    mocks.endRunningTrial.mockResolvedValue(false);

    await expect(
      crmOrganizationTrialService.endWorkspaceTrial(ORGANIZATION_ID),
    ).rejects.toMatchObject({ code: "NO_RUNNING_TRIAL" });
    expect(mocks.trimToFreeTierSeats).not.toHaveBeenCalled();
  });

  it("refuses an organization that is not linked to a brand", async () => {
    mocks.findBrandWorkspaceStatus.mockResolvedValue({ ...brandWorkspace, linkedBrandId: null });

    await expect(
      crmOrganizationTrialService.endWorkspaceTrial(ORGANIZATION_ID),
    ).rejects.toMatchObject({ code: "NOT_BRAND_WORKSPACE" });
  });

  it("reports a workspace that does not exist", async () => {
    mocks.findBrandWorkspaceStatus.mockResolvedValue(null);

    await expect(
      crmOrganizationTrialService.endWorkspaceTrial(ORGANIZATION_ID),
    ).rejects.toMatchObject({ code: "ORGANIZATION_NOT_FOUND" });
  });
});

describe("trimWorkspaceToFreeTier", () => {
  it("announces each paused member and emails the owner who was paused", async () => {
    mocks.trimToFreeTierSeats.mockResolvedValue({
      pausedMembers: [
        { id: "user-2", name: "Sita Rai" },
        { id: "user-3", name: "Ram Thapa" },
      ],
      revokedInviteCount: 1,
    });

    await crmOrganizationTrialService.trimWorkspaceToFreeTier(brandWorkspace);

    expect(mocks.publishEvent).toHaveBeenCalledTimes(2);
    expect(mocks.publishEvent).toHaveBeenCalledWith("crm.membership.ended", {
      organizationId: ORGANIZATION_ID,
      userId: "user-2",
    });
    expect(mocks.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "owner@aamo.test",
        body: expect.stringContaining("Sita Rai, Ram Thapa"),
      }),
    );
  });

  it("does nothing and sends nothing when nobody was paused", async () => {
    mocks.trimToFreeTierSeats.mockResolvedValue({ pausedMembers: [], revokedInviteCount: 0 });

    await crmOrganizationTrialService.trimWorkspaceToFreeTier(brandWorkspace);

    expect(mocks.publishEvent).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("returns null without announcing when the workspace has a subscription", async () => {
    mocks.trimToFreeTierSeats.mockResolvedValue(null);

    await expect(
      crmOrganizationTrialService.trimWorkspaceToFreeTier(brandWorkspace),
    ).resolves.toBeNull();
    expect(mocks.publishEvent).not.toHaveBeenCalled();
  });

  it("keeps going when announcing one paused member fails", async () => {
    mocks.trimToFreeTierSeats.mockResolvedValue({
      pausedMembers: [
        { id: "user-2", name: "Sita Rai" },
        { id: "user-3", name: "Ram Thapa" },
      ],
      revokedInviteCount: 0,
    });
    mocks.publishEvent.mockRejectedValueOnce(new Error("redis down"));

    await crmOrganizationTrialService.trimWorkspaceToFreeTier(brandWorkspace);

    expect(mocks.publishEvent).toHaveBeenCalledTimes(2);
    expect(mocks.sendEmail).toHaveBeenCalled();
  });
});
