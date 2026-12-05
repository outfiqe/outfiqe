import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { readFreeDiskMegabytes } from "./disk-space.utils.js";

describe("readFreeDiskMegabytes", () => {
  it("reports the free space of the filesystem holding a directory", async () => {
    const freeMegabytes = await readFreeDiskMegabytes(tmpdir());

    expect(Number.isInteger(freeMegabytes)).toBe(true);
    expect(freeMegabytes).toBeGreaterThanOrEqual(0);
  });

  it("rejects for a directory that does not exist", async () => {
    await expect(
      readFreeDiskMegabytes(path.join(tmpdir(), "outfiqe-no-such-directory")),
    ).rejects.toThrow();
  });
});
