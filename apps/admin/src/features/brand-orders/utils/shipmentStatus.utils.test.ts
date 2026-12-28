import { describe, expect, it } from "vitest";

import {
  canRequestCancellation,
  nextShipmentStatus,
  unitsStillToSend,
} from "./shipmentStatus.utils";

describe("nextShipmentStatus", () => {
  it("walks a shipment forward one step at a time", () => {
    expect(nextShipmentStatus("PLACED")).toBe("PACKED");
    expect(nextShipmentStatus("PACKED")).toBe("SHIPPED");
    expect(nextShipmentStatus("SHIPPED")).toBe("DELIVERED");
  });

  it("has no next step once a shipment is finished", () => {
    expect(nextShipmentStatus("DELIVERED")).toBeNull();
    expect(nextShipmentStatus("CANCELLED")).toBeNull();
  });
});

describe("canRequestCancellation", () => {
  it("allows a request until the shipment is delivered or closed", () => {
    expect(canRequestCancellation("PLACED")).toBe(true);
    expect(canRequestCancellation("PACKED")).toBe(true);
    expect(canRequestCancellation("SHIPPED")).toBe(true);
    expect(canRequestCancellation("DELIVERED")).toBe(false);
    expect(canRequestCancellation("CANCELLED")).toBe(false);
  });
});

describe("unitsStillToSend", () => {
  it("leaves out units that were refunded", () => {
    expect(unitsStillToSend({ qty: 3, refundedQty: 1 })).toBe(2);
  });
});
