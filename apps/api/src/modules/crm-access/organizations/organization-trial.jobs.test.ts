import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findOrganizationIdsDueForSeatTrim: vi.fn(),
  findOrganizationById: vi.fn(),
  trimWorkspaceToFreeTier: vi.fn(),
  logError: vi.fn(),
}));

vi.mock("#lib/winston.utils.js", () => ({ default: { error: mocks.logError } }));
vi.mock("./organization.repository.js", () => ({
  crmOrganizationRepository: { findOrganizationById: mocks.findOrganizationById },
}));
vi.mock("./organization-trial.repository.js", () => ({
  crmOrganizationTrialRepository: {
    findOrganizationIdsDueForSeatTrim: mocks.findOrganizationIdsDueForSeatTrim,
  },
}));
vi.mock("./organization-trial.service.js", () => ({
  crmOrganizationTrialService: { trimWorkspaceToFreeTier: mocks.trimWorkspaceToFreeTier },
}));

const { runCrmTrialExpirySweep } = await import("./organization-trial.jobs.js");

beforeEach(() => {
  vi.resetAllMocks();
});

describe("runCrmTrialExpirySweep", () => {
  it("trims every workspace whose trial has ended and counts who was paused", async () => {
    mocks.findOrganizationIdsDueForSeatTrim.mockResolvedValue(["org-1", "org-2"]);
    mocks.findOrganizationById.mockImplementation(async (id: string) => ({ id }));
    mocks.trimWorkspaceToFreeTier
      .mockResolvedValueOnce({ pausedMembers: [{ id: "u1", name: "A" }], revokedInviteCount: 0 })
      .mockResolvedValueOnce({
        pausedMembers: [
          { id: "u2", name: "B" },
          { id: "u3", name: "C" },
        ],
        revokedInviteCount: 1,
      });

    await expect(runCrmTrialExpirySweep()).resolves.toEqual({
      workspacesTrimmed: 2,
      membersPaused: 3,
    });
  });

  it("does nothing when no workspace is due", async () => {
    mocks.findOrganizationIdsDueForSeatTrim.mockResolvedValue([]);

    await expect(runCrmTrialExpirySweep()).resolves.toEqual({
      workspacesTrimmed: 0,
      membersPaused: 0,
    });
    expect(mocks.trimWorkspaceToFreeTier).not.toHaveBeenCalled();
  });

  it("logs a failing workspace and carries on with the rest", async () => {
    mocks.findOrganizationIdsDueForSeatTrim.mockResolvedValue(["org-1", "org-2"]);
    mocks.findOrganizationById.mockImplementation(async (id: string) => ({ id }));
    mocks.trimWorkspaceToFreeTier
      .mockRejectedValueOnce(new Error("deadlock"))
      .mockResolvedValueOnce({ pausedMembers: [], revokedInviteCount: 0 });

    await expect(runCrmTrialExpirySweep()).resolves.toEqual({
      workspacesTrimmed: 1,
      membersPaused: 0,
    });
    expect(mocks.logError).toHaveBeenCalledTimes(1);
  });

  it("skips a workspace that no longer exists or has since gained a subscription", async () => {
    mocks.findOrganizationIdsDueForSeatTrim.mockResolvedValue(["gone", "subscribed"]);
    mocks.findOrganizationById
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "subscribed" });
    mocks.trimWorkspaceToFreeTier.mockResolvedValue(null);

    await expect(runCrmTrialExpirySweep()).resolves.toEqual({
      workspacesTrimmed: 0,
      membersPaused: 0,
    });
  });
});
