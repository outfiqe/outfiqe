import { describe, expect, it } from "vitest";

import { MAX_PHOTO_SIZE_BYTES } from "../constants/museApplication.constants";
import { buildPhotoFingerprint, findPhotoFileProblem } from "./musePhotoFiles";

const buildFile = (name: string, type: string, lastModified = 1) =>
  new File(["bytes"], name, { type, lastModified });

describe("findPhotoFileProblem", () => {
  it.each(["image/jpeg", "image/png", "image/webp"])("accepts %s", (type) => {
    expect(findPhotoFileProblem(buildFile("look", type))).toBeNull();
  });

  it.each(["image/gif", "image/heic", "application/pdf"])("rejects %s", (type) => {
    expect(findPhotoFileProblem(buildFile("look", type))).toMatch(/JPG, PNG or WebP/);
  });

  it("rejects a photo over the size limit and names the limit", () => {
    const oversizedFile = new File(["bytes"], "big.jpg", { type: "image/jpeg" });
    Object.defineProperty(oversizedFile, "size", { value: MAX_PHOTO_SIZE_BYTES + 1 });

    expect(findPhotoFileProblem(oversizedFile)).toBe("big.jpg is bigger than 5 MB.");
  });

  it("accepts a photo exactly at the size limit", () => {
    const limitFile = new File(["bytes"], "limit.jpg", { type: "image/jpeg" });
    Object.defineProperty(limitFile, "size", { value: MAX_PHOTO_SIZE_BYTES });

    expect(findPhotoFileProblem(limitFile)).toBeNull();
  });
});

describe("buildPhotoFingerprint", () => {
  it("tells apart files that differ in name, size or modified time", () => {
    const original = buildPhotoFingerprint(buildFile("a.jpg", "image/jpeg", 1));

    expect(buildPhotoFingerprint(buildFile("a.jpg", "image/jpeg", 1))).toBe(original);
    expect(buildPhotoFingerprint(buildFile("b.jpg", "image/jpeg", 1))).not.toBe(original);
    expect(buildPhotoFingerprint(buildFile("a.jpg", "image/jpeg", 2))).not.toBe(original);
  });
});
