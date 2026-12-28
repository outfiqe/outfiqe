import { describe, expect, it } from "vitest";

import { isDeliveredByOutfiqe } from "./shipmentStatus";

describe("isDeliveredByOutfiqe", () => {
  it("is true only for the Outfiqe delivery flow", () => {
    expect(isDeliveredByOutfiqe({ fulfilmentMode: "OUTFIQE_LOGISTICS" })).toBe(true);
    expect(isDeliveredByOutfiqe({ fulfilmentMode: "BRAND_SHIPS" })).toBe(false);
  });
});
