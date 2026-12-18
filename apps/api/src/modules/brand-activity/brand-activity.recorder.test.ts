import { beforeEach, describe, expect, it, vi } from "vitest";

import { BrandActivityAction, BrandActivityOutcome } from "#generated/prisma/enums.js";

import { brandActivityRecorder } from "./brand-activity.recorder.js";

const { insert, loggerError } = vi.hoisted(() => ({ insert: vi.fn(), loggerError: vi.fn() }));

vi.mock("#db/prisma.js", () => ({ prisma: { client: "prisma" } }));
vi.mock("./brand-activity.repository.js", () => ({ brandActivityRepository: { insert } }));
vi.mock("#lib/winston.utils.js", () => ({ default: { error: loggerError } }));

const DENIED_ATTEMPT = {
  brandId: "brand-id",
  userId: "staff-user-id",
  attemptedPermission: "prices:manage",
};

describe("brandActivityRecorder.recordDeniedAccess", () => {
  beforeEach(() => {
    insert.mockReset();
    loggerError.mockReset();
  });

  it("writes a denied entry for the brand without a request address", async () => {
    insert.mockResolvedValue(undefined);

    await brandActivityRecorder.recordDeniedAccess(DENIED_ATTEMPT);

    expect(insert).toHaveBeenCalledWith(
      { client: "prisma" },
      expect.objectContaining({
        brandId: "brand-id",
        actor: { userId: "staff-user-id", ipAddress: null },
        action: BrandActivityAction.PERMISSION_DENIED,
        outcome: BrandActivityOutcome.DENIED,
        attemptedPermission: "prices:manage",
      }),
    );
  });

  it("logs and swallows a failed write so the refusal still reaches the caller", async () => {
    insert.mockRejectedValue(new Error("database down"));

    await expect(brandActivityRecorder.recordDeniedAccess(DENIED_ATTEMPT)).resolves.toBeUndefined();

    expect(loggerError).toHaveBeenCalledOnce();
  });
});
