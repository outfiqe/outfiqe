import { describe, expect, it } from "vitest";

import { ALL_AUDIENCES } from "@/shared/components/AudienceFilter";
import { ALL_TYPE_ID } from "@/shared/components/CategoryTypeFilters";

import { toTasteFilterQuery } from "./tasteFilterQuery";

describe("toTasteFilterQuery", () => {
  it("combines the category, type and audience", () => {
    expect(toTasteFilterQuery({ categorySlug: "tops", typeId: "shirts", audience: "MEN" })).toBe(
      "category=tops&type=shirts&audience=men",
    );
  });

  it("leaves out choices that mean everything", () => {
    expect(
      toTasteFilterQuery({ categorySlug: "tops", typeId: ALL_TYPE_ID, audience: ALL_AUDIENCES }),
    ).toBe("category=tops");
    expect(toTasteFilterQuery({ categorySlug: "tops" })).toBe("category=tops");
  });
});
