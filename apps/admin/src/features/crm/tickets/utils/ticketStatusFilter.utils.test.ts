import { describe, expect, it } from "vitest";

import { NO_STATUS_FILTER, STILL_OPEN_FILTER } from "../constants/ticketStatusFilter";
import { countForStatusFilter, toStatusParams } from "./ticketStatusFilter.utils";

const STATUS_COUNTS = { OPEN: 2, IN_PROGRESS: 3, RESOLVED: 5, CLOSED: 7 };

describe("countForStatusFilter", () => {
  it("adds up the statuses each chip covers", () => {
    expect(countForStatusFilter(STATUS_COUNTS, NO_STATUS_FILTER)).toBe(17);
    expect(countForStatusFilter(STATUS_COUNTS, STILL_OPEN_FILTER)).toBe(5);
    expect(countForStatusFilter(STATUS_COUNTS, "RESOLVED")).toBe(5);
  });

  it("shows no number until the counts arrive", () => {
    expect(countForStatusFilter(undefined, NO_STATUS_FILTER)).toBeUndefined();
  });
});

describe("toStatusParams", () => {
  it("turns each chip into the list request it stands for", () => {
    expect(toStatusParams(NO_STATUS_FILTER)).toEqual({});
    expect(toStatusParams(STILL_OPEN_FILTER)).toEqual({ activeOnly: "true" });
    expect(toStatusParams("CLOSED")).toEqual({ status: "CLOSED" });
  });
});
