import { describe, expect, it } from "vitest";

import {
  DEFAULT_BRAND_ACTIVITY_PAGE_SIZE,
  MAX_BRAND_ACTIVITY_PAGE_SIZE,
} from "./brand-activity.constants.js";
import { listBrandActivityQuerySchema } from "./brand-activity.schemas.js";

const SOME_UUID = "0b6f3a1e-5c1d-4a83-9f0a-0f1b9a3c7d21";

describe("listBrandActivityQuerySchema", () => {
  it("defaults the page size", () => {
    expect(listBrandActivityQuerySchema.parse({}).limit).toBe(DEFAULT_BRAND_ACTIVITY_PAGE_SIZE);
  });

  it.each([1, MAX_BRAND_ACTIVITY_PAGE_SIZE])("accepts a limit of %i", (limit) => {
    expect(listBrandActivityQuerySchema.parse({ limit }).limit).toBe(limit);
  });

  it.each([0, -1, MAX_BRAND_ACTIVITY_PAGE_SIZE + 1, 1.5, "abc"])(
    "refuses a limit of %s",
    (limit) => {
      expect(listBrandActivityQuerySchema.safeParse({ limit }).success).toBe(false);
    },
  );

  it("accepts a known area and refuses an unknown one", () => {
    expect(listBrandActivityQuerySchema.safeParse({ area: "stock" }).success).toBe(true);
    expect(listBrandActivityQuerySchema.safeParse({ area: "payroll" }).success).toBe(false);
  });

  it("refuses a cursor or actor that is not an id", () => {
    expect(listBrandActivityQuerySchema.safeParse({ cursor: "latest" }).success).toBe(false);
    expect(listBrandActivityQuerySchema.safeParse({ actorUserId: "me" }).success).toBe(false);
    expect(
      listBrandActivityQuerySchema.safeParse({ cursor: SOME_UUID, actorUserId: SOME_UUID }).success,
    ).toBe(true);
  });

  it("refuses a start date after the end date", () => {
    expect(
      listBrandActivityQuerySchema.safeParse({ from: "2026-12-10", to: "2026-12-01" }).success,
    ).toBe(false);
    expect(
      listBrandActivityQuerySchema.safeParse({ from: "2026-12-01", to: "2026-12-01" }).success,
    ).toBe(true);
  });
});
