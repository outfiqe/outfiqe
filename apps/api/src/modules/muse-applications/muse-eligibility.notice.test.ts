import { beforeEach, describe, expect, it, vi } from "vitest";

import { DomainEvents } from "#events/event-bus.js";

import { MUSE_ELIGIBILITY_NOTICE_BATCH_SIZE } from "./muse-eligibility.constants.js";
import { runMuseEligibilityNotice } from "./muse-eligibility.notice.js";

const {
  findNoticeCandidates,
  claimNotice,
  releaseNotice,
  getEligibility,
  loadThresholds,
  publish,
  sendEmail,
  cacheGet,
  cacheSet,
  cacheInvalidate,
} = vi.hoisted(() => ({
  findNoticeCandidates: vi.fn(),
  claimNotice: vi.fn(),
  releaseNotice: vi.fn(),
  getEligibility: vi.fn(),
  loadThresholds: vi.fn(),
  publish: vi.fn(),
  sendEmail: vi.fn(),
  cacheGet: vi.fn(),
  cacheSet: vi.fn(),
  cacheInvalidate: vi.fn(),
}));

vi.mock("./muse-eligibility.repository.js", () => ({
  museEligibilityRepository: { findNoticeCandidates, claimNotice, releaseNotice },
}));
vi.mock("./muse-eligibility.service.js", () => ({
  museEligibilityService: { getEligibility, loadThresholds },
}));
vi.mock("#events/event-bus.js", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  eventBus: { publish },
}));
vi.mock("#lib/email.utils.js", () => ({ sendEmail }));
vi.mock("#redis/cache.service.js", () => ({
  cacheService: { get: cacheGet, set: cacheSet, invalidate: cacheInvalidate },
}));

const aCandidate = (id: string) => ({ id, email: `${id}@example.com` });

const aFullBatch = () =>
  Array.from({ length: MUSE_ELIGIBILITY_NOTICE_BATCH_SIZE }, (_, index) =>
    aCandidate(`member-${String(index).padStart(4, "0")}`),
  );

describe("runMuseEligibilityNotice", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    loadThresholds.mockResolvedValue({
      minFollowers: 25,
      minAccountAgeDays: 14,
      qualifiedViewsWindowDays: 30,
    });
    cacheGet.mockResolvedValue(null);
    claimNotice.mockResolvedValue(true);
    sendEmail.mockResolvedValue(true);
    getEligibility.mockResolvedValue({ isEligible: true });
  });

  it("announces an eligible member once through a claim, an event and an email", async () => {
    findNoticeCandidates.mockResolvedValue([aCandidate("member-1")]);

    await runMuseEligibilityNotice();

    expect(claimNotice).toHaveBeenCalledWith("member-1", expect.any(Date));
    expect(publish).toHaveBeenCalledWith(DomainEvents.MUSE_ELIGIBILITY_REACHED, {
      userId: "member-1",
    });
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "member-1@example.com" }));
  });

  it("skips members who are not eligible yet", async () => {
    findNoticeCandidates.mockResolvedValue([aCandidate("member-1")]);
    getEligibility.mockResolvedValue({ isEligible: false });

    await runMuseEligibilityNotice();

    expect(claimNotice).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
  });

  it("does not publish or email when another run already claimed the member", async () => {
    findNoticeCandidates.mockResolvedValue([aCandidate("member-1")]);
    claimNotice.mockResolvedValue(false);

    await runMuseEligibilityNotice();

    expect(publish).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("releases the claim when the event cannot be published so the next run retries", async () => {
    findNoticeCandidates.mockResolvedValue([aCandidate("member-1"), aCandidate("member-2")]);
    publish.mockRejectedValueOnce(new Error("redis down"));

    await runMuseEligibilityNotice();

    expect(releaseNotice).toHaveBeenCalledWith("member-1", expect.any(Date));
    expect(publish).toHaveBeenCalledTimes(2);
    expect(releaseNotice).toHaveBeenCalledTimes(1);
  });

  it("still counts the member as notified when only the email fails", async () => {
    findNoticeCandidates.mockResolvedValue([aCandidate("member-1")]);
    sendEmail.mockRejectedValue(new Error("smtp down"));

    await runMuseEligibilityNotice();

    expect(publish).toHaveBeenCalledTimes(1);
    expect(releaseNotice).not.toHaveBeenCalled();
  });

  it("keeps going when one member cannot be evaluated", async () => {
    findNoticeCandidates.mockResolvedValue([aCandidate("member-1"), aCandidate("member-2")]);
    getEligibility.mockRejectedValueOnce(new Error("db hiccup"));

    await runMuseEligibilityNotice();

    expect(publish).toHaveBeenCalledWith(DomainEvents.MUSE_ELIGIBILITY_REACHED, {
      userId: "member-2",
    });
  });

  it("resumes after the saved cursor and clears it once the scan reaches the end", async () => {
    cacheGet.mockResolvedValue("member-0500");
    findNoticeCandidates.mockResolvedValue([]);

    await runMuseEligibilityNotice();

    expect(findNoticeCandidates).toHaveBeenCalledWith(
      expect.objectContaining({ afterUserId: "member-0500", minFollowers: 25 }),
    );
    expect(cacheInvalidate).toHaveBeenCalledTimes(1);
  });

  it("stops after the batch limit and saves where the next run should continue", async () => {
    getEligibility.mockResolvedValue({ isEligible: false });
    findNoticeCandidates.mockResolvedValue(aFullBatch());

    await runMuseEligibilityNotice();

    const lastCandidateId = aFullBatch().at(-1)?.id;
    expect(cacheSet).toHaveBeenCalledWith(
      "cache:muse-eligibility-notice:cursor",
      lastCandidateId,
      expect.any(Number),
    );
  });

  it("starts from the beginning when the saved cursor cannot be read", async () => {
    cacheGet.mockRejectedValue(new Error("redis down"));
    findNoticeCandidates.mockResolvedValue([]);

    await runMuseEligibilityNotice();

    expect(findNoticeCandidates).toHaveBeenCalledWith(
      expect.objectContaining({ afterUserId: null }),
    );
  });
});
