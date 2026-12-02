import { describe, expect, it } from "vitest";

import {
  createAreaSchema,
  listLocationsQuerySchema,
  searchLocationsQuerySchema,
  updateLocationSchema,
} from "./location.schemas.js";

const PARENT_ID = "6f1b1c0e-3c53-4d7e-9a25-0d4b5d2f9a11";

describe("searchLocationsQuerySchema", () => {
  it("defaults the limit and country", () => {
    expect(searchLocationsQuerySchema.parse({ q: "god" })).toEqual({
      q: "god",
      limit: 10,
      countryCode: "NP",
    });
  });

  it("rejects a one-character query and an oversized limit", () => {
    expect(searchLocationsQuerySchema.safeParse({ q: "g" }).success).toBe(false);
    expect(searchLocationsQuerySchema.safeParse({ q: "god", limit: 26 }).success).toBe(false);
  });
});

describe("listLocationsQuerySchema", () => {
  it("allows no parent and rejects a malformed one", () => {
    expect(listLocationsQuerySchema.safeParse({}).success).toBe(true);
    expect(listLocationsQuerySchema.safeParse({ parentId: "nope" }).success).toBe(false);
  });
});

describe("createAreaSchema", () => {
  it("trims the name and requires a parent", () => {
    expect(createAreaSchema.parse({ parentId: PARENT_ID, name: "  Patan " }).name).toBe("Patan");
    expect(createAreaSchema.safeParse({ name: "Patan" }).success).toBe(false);
    expect(createAreaSchema.safeParse({ parentId: PARENT_ID, name: "   " }).success).toBe(false);
  });
});

describe("updateLocationSchema", () => {
  it("needs at least one change", () => {
    expect(updateLocationSchema.safeParse({}).success).toBe(false);
    expect(updateLocationSchema.safeParse({ isActive: false }).success).toBe(true);
    expect(updateLocationSchema.safeParse({ name: "Patan" }).success).toBe(true);
  });
});
