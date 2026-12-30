import { describe, expect, it } from "vitest";

import { toParcelSearchWhere } from "./shipment-search.utils.js";

const nameAndPartnerNumberMatches = (searchTerm: string) => [
  { order: { fullName: { contains: searchTerm, mode: "insensitive" } } },
  { bookings: { some: { partnerReference: { contains: searchTerm, mode: "insensitive" } } } },
];

describe("toParcelSearchWhere", () => {
  it("matches a parcel code typed with dashes and lower case against the stored code", () => {
    expect(toParcelSearchWhere("ofq-7k2m-9qab").OR).toContainEqual({
      trackingCode: { contains: "OFQ7K2M9QAB" },
    });
  });

  it("matches an order reference against the start of the order id", () => {
    expect(toParcelSearchWhere("#CB34B663").OR).toContainEqual({
      orderId: {
        gte: "cb34b663-0000-0000-0000-000000000000",
        lte: "cb34b663-ffff-ffff-ffff-ffffffffffff",
      },
    });
  });

  it("matches a full order id", () => {
    const orderId = "CB34B663-EF6B-495A-BD6F-CAFCBB243ECF";

    expect(toParcelSearchWhere(orderId).OR).toContainEqual({ orderId: orderId.toLowerCase() });
  });

  it("does not let a search made of separators match every tracking code", () => {
    expect(toParcelSearchWhere("-").OR).toEqual(nameAndPartnerNumberMatches("-"));
  });
});
