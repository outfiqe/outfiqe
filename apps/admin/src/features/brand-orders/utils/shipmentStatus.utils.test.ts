import { describe, expect, it } from "vitest";

import {
  canRequestCancellation,
  describeShipmentStatus,
  formatShortOrderId,
  nextShipmentStatus,
  unitsStillToSend,
} from "./shipmentStatus.utils";

describe("describeShipmentStatus", () => {
  it("uses the pickup stage for a shipment Outfiqe collects", () => {
    expect(
      describeShipmentStatus({
        status: "PLACED",
        fulfilmentMode: "OUTFIQE_LOGISTICS",
        pickupStatus: "READY_FOR_PICKUP",
      }),
    ).toEqual({ label: "Ready for pickup", tone: "positive" });
  });

  it("falls back to the fulfilment status when there is no pickup stage", () => {
    expect(
      describeShipmentStatus({
        status: "PLACED",
        fulfilmentMode: "OUTFIQE_LOGISTICS",
        pickupStatus: null,
      }),
    ).toEqual({ label: "To pack", tone: "neutral" });
  });

  it("ignores the pickup stage when the brand ships the parcel itself", () => {
    expect(
      describeShipmentStatus({
        status: "SHIPPED",
        fulfilmentMode: "BRAND_SHIPS",
        pickupStatus: "READY_FOR_PICKUP",
      }),
    ).toEqual({ label: "Shipped", tone: "neutral" });
  });

  it("shows a cancelled shipment as negative", () => {
    expect(
      describeShipmentStatus({
        status: "CANCELLED",
        fulfilmentMode: "BRAND_SHIPS",
        pickupStatus: null,
      }).tone,
    ).toBe("negative");
  });
});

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

describe("formatShortOrderId", () => {
  it("shortens an order id to eight upper-case characters", () => {
    expect(formatShortOrderId("a1b2c3d4-e5f6-7890-abcd-ef1234567890")).toBe("A1B2C3D4");
  });
});

describe("unitsStillToSend", () => {
  it("leaves out units that were refunded", () => {
    expect(unitsStillToSend({ qty: 3, refundedQty: 1 })).toBe(2);
  });
});
