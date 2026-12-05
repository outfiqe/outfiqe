import { describe, expect, it } from "vitest";

import { groupBusinessDetails } from "./groupBusinessDetails";

describe("groupBusinessDetails", () => {
  it("keeps only filled values, split into company and grievance rows", () => {
    const { companyRows, grievanceRows } = groupBusinessDetails({
      legalName: "Sample Shop",
      grievanceOfficerName: "Sample Person",
    });

    expect(companyRows).toEqual([
      { field: "legalName", label: "Legal name", value: "Sample Shop" },
    ]);
    expect(grievanceRows).toEqual([
      { field: "grievanceOfficerName", label: "Name", value: "Sample Person" },
    ]);
  });

  it("returns no rows when nothing is filled", () => {
    expect(groupBusinessDetails({})).toEqual({ companyRows: [], grievanceRows: [] });
  });
});
