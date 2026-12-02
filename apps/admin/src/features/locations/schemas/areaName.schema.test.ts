import { describe, expect, it } from "vitest";

import { AREA_NAME_MAX_LENGTH } from "../constants/location.constants";
import { areaNameFormSchema } from "./areaName.schema";

describe("areaNameFormSchema", () => {
  it("accepts a name and trims it", () => {
    const parsedName = areaNameFormSchema.safeParse({ name: "  Jawalakhel  " });

    expect(parsedName.success && parsedName.data.name).toBe("Jawalakhel");
  });

  it("asks for a name when it is blank", () => {
    const parsedName = areaNameFormSchema.safeParse({ name: "   " });

    expect(parsedName.success).toBe(false);
    expect(!parsedName.success && parsedName.error.issues[0]?.message).toBe(
      "Enter a name for the area.",
    );
  });

  it("rejects a name that is too long", () => {
    const parsedName = areaNameFormSchema.safeParse({ name: "a".repeat(AREA_NAME_MAX_LENGTH + 1) });

    expect(parsedName.success).toBe(false);
  });
});
