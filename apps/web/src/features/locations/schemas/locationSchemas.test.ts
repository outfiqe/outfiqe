import { describe, expect, it } from "vitest";

import { buildRequiredLocationSchema } from "./locationSchemas";

describe("buildRequiredLocationSchema", () => {
  const schema = buildRequiredLocationSchema("Choose a place");

  it("accepts a chosen place", () => {
    expect(schema.safeParse({ locationId: "location-1", label: "Lalitpur" }).success).toBe(true);
  });

  it("asks for a place when none was chosen", () => {
    const result = schema.safeParse(undefined);

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Choose a place");
  });
});
