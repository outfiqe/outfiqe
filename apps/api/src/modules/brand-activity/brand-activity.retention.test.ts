import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  BRAND_ACTIVITY_RETENTION_BATCH_SIZE,
  BRAND_ACTIVITY_RETENTION_DAYS,
  BRAND_ACTIVITY_RETENTION_MAX_BATCHES,
} from "./brand-activity.constants.js";
import { runBrandActivityRetentionSweep } from "./brand-activity.retention.js";

const { deleteExpiredBatch } = vi.hoisted(() => ({ deleteExpiredBatch: vi.fn() }));

vi.mock("./brand-activity.repository.js", () => ({
  brandActivityRepository: { deleteExpiredBatch },
}));

describe("runBrandActivityRetentionSweep", () => {
  beforeEach(() => {
    deleteExpiredBatch.mockReset();
  });

  it("deletes with the retention period and stops after a partial batch", async () => {
    deleteExpiredBatch
      .mockResolvedValueOnce(BRAND_ACTIVITY_RETENTION_BATCH_SIZE)
      .mockResolvedValueOnce(3);

    const { deleted } = await runBrandActivityRetentionSweep();

    expect(deleted).toBe(BRAND_ACTIVITY_RETENTION_BATCH_SIZE + 3);
    expect(deleteExpiredBatch).toHaveBeenCalledTimes(2);
    expect(deleteExpiredBatch).toHaveBeenCalledWith(
      BRAND_ACTIVITY_RETENTION_DAYS,
      BRAND_ACTIVITY_RETENTION_BATCH_SIZE,
    );
  });

  it("does nothing more when nothing has expired", async () => {
    deleteExpiredBatch.mockResolvedValue(0);

    await expect(runBrandActivityRetentionSweep()).resolves.toEqual({ deleted: 0 });
    expect(deleteExpiredBatch).toHaveBeenCalledOnce();
  });

  it("stops at the batch cap even when more rows remain", async () => {
    deleteExpiredBatch.mockResolvedValue(BRAND_ACTIVITY_RETENTION_BATCH_SIZE);

    await runBrandActivityRetentionSweep();

    expect(deleteExpiredBatch).toHaveBeenCalledTimes(BRAND_ACTIVITY_RETENTION_MAX_BATCHES);
  });
});
