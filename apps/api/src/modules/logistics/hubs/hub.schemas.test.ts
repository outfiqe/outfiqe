import { describe, expect, it } from "vitest";

import { hubBodySchema } from "./hub.schemas.js";

const validHub = {
  name: "Kathmandu Hub",
  countryCode: "np",
  address: "Teku Road",
  city: "Kathmandu",
  phone: "9812345678",
  timeZone: "Asia/Kathmandu",
  workingDays: [0, 1, 2, 3, 4, 5],
  openTime: "09:00",
  closeTime: "19:00",
  pickupRoundTimes: ["11:00", "15:00"],
  readyCutoffMinutes: 60,
  partnerCollectionTime: "17:30",
};

const issuePathsFor = (candidate: unknown) => {
  const result = hubBodySchema.safeParse(candidate);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
};

describe("hubBodySchema", () => {
  it("accepts a valid hub and upper-cases the country", () => {
    const parsed = hubBodySchema.parse(validHub);

    expect(parsed.countryCode).toBe("NP");
    expect(parsed.isActive).toBe(true);
  });

  it("leaves the shelf spot count out when it isn't sent", () => {
    expect(hubBodySchema.parse(validHub).shelfSpotCount).toBeUndefined();
  });

  it("accepts a shelf spot count from 0 to 500", () => {
    expect(issuePathsFor({ ...validHub, shelfSpotCount: 0 })).toEqual([]);
    expect(issuePathsFor({ ...validHub, shelfSpotCount: 500 })).toEqual([]);
  });

  it.each([-1, 501, 1.5])("rejects a shelf spot count of %s", (shelfSpotCount) => {
    expect(issuePathsFor({ ...validHub, shelfSpotCount })).toContain("shelfSpotCount");
  });

  it("rejects a time that isn't 24-hour HH:mm", () => {
    expect(issuePathsFor({ ...validHub, openTime: "9am" })).toContain("openTime");
  });

  it("rejects a hub that closes before it opens", () => {
    expect(issuePathsFor({ ...validHub, openTime: "19:00", closeTime: "09:00" })).toContain(
      "closeTime",
    );
  });

  it("rejects a pickup round outside opening hours", () => {
    expect(issuePathsFor({ ...validHub, pickupRoundTimes: ["08:00"] })).toContain(
      "pickupRoundTimes",
    );
  });

  it("rejects partner collection outside opening hours", () => {
    expect(issuePathsFor({ ...validHub, partnerCollectionTime: "20:00" })).toContain(
      "partnerCollectionTime",
    );
  });

  it("rejects a repeated working day", () => {
    expect(issuePathsFor({ ...validHub, workingDays: [1, 1] })).toContain("workingDays");
  });

  it("rejects an unknown time zone", () => {
    expect(issuePathsFor({ ...validHub, timeZone: "Mars/Olympus" })).toContain("timeZone");
  });
});
