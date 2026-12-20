import { describe, expect, it } from "vitest";

import type { MuseEligibilityCriteria } from "../api/creatorsSchemas";
import { toEligibilityCriterionRows } from "./eligibilitySnapshot.utils";

const criteria = (
  cleanRecord: MuseEligibilityCriteria["cleanRecord"],
): MuseEligibilityCriteria => ({
  followers: { current: 1, required: 10, met: false },
  qualifiedViews: { current: 100, required: 100, windowDays: 1, met: true },
  accountAge: { currentDays: 1, requiredDays: 14, met: false },
  activeWeeks: { current: 2, required: 2, windowWeeks: 4, met: true },
  cleanRecord,
});

const cleanRecordRow = (cleanRecord: MuseEligibilityCriteria["cleanRecord"]) =>
  toEligibilityCriterionRows(criteria(cleanRecord)).find(({ id }) => id === "cleanRecord")!;

describe("toEligibilityCriterionRows", () => {
  it("pairs current and required values and pluralizes units", () => {
    const rows = toEligibilityCriterionRows(
      criteria({ met: true, restrictedUntil: null, lastViolationAt: null }),
    );

    expect(rows.map(({ id }) => id)).toEqual([
      "followers",
      "qualifiedViews",
      "accountAge",
      "activeWeeks",
      "cleanRecord",
    ]);
    expect(rows[1]).toMatchObject({ label: "Qualified views (last 1 day)", met: true });
    expect(rows[2]).toMatchObject({ current: "1 day", required: "14 days", met: false });
    expect(rows[3]).toMatchObject({ label: "Active weeks (last 4 weeks)" });
  });

  it("describes a clean record, a restriction and a past violation", () => {
    expect(
      cleanRecordRow({ met: true, restrictedUntil: null, lastViolationAt: null }).current,
    ).toBe("No recent violations");
    expect(
      cleanRecordRow({
        met: false,
        restrictedUntil: "2027-01-10T00:00:00.000Z",
        lastViolationAt: null,
      }).current,
    ).toMatch(/^Restricted until/);
    expect(
      cleanRecordRow({
        met: false,
        restrictedUntil: null,
        lastViolationAt: "2026-12-01T00:00:00.000Z",
      }).current,
    ).toMatch(/^Last violation/);
  });
});
