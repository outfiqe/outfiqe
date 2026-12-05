import { describe, expect, it } from "vitest";

import { createCollectionCapper } from "./account-privacy.utils.js";

const LIMIT = 2;

describe("createCollectionCapper", () => {
  it("keeps a collection that fits within the cap", () => {
    const { capCollection, truncatedCollections } = createCollectionCapper(LIMIT);

    expect(capCollection("reviews", [1, 2])).toEqual([1, 2]);
    expect(truncatedCollections).toEqual([]);
  });

  it("cuts a longer collection to the cap and names it", () => {
    const { capCollection, truncatedCollections } = createCollectionCapper(LIMIT);

    expect(capCollection("orders", [1, 2, 3])).toEqual([1, 2]);
    expect(truncatedCollections).toEqual(["orders"]);
  });
});
