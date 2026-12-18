import { describe, expect, it } from "vitest";

import {
  EMPTY_WORKSPACE_TRIAL_FORM,
  workspaceTrialFormSchema,
  type WorkspaceTrialFormValues,
} from "./workspaceTrialForm.schema";

const messagesFor = (values: WorkspaceTrialFormValues) => {
  const result = workspaceTrialFormSchema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe("workspaceTrialFormSchema", () => {
  it("accepts a length with the default one staff seat", () => {
    expect(messagesFor({ ...EMPTY_WORKSPACE_TRIAL_FORM, days: "45" })).toEqual([]);
  });

  it("accepts the smallest and largest values", () => {
    expect(messagesFor({ days: "1", staffSeats: "1" })).toEqual([]);
    expect(messagesFor({ days: "365", staffSeats: "50" })).toEqual([]);
  });

  it("asks for the number of days when it is empty", () => {
    expect(messagesFor(EMPTY_WORKSPACE_TRIAL_FORM)).toContain("Enter the number of days.");
  });

  it("rejects zero and more than a year of days", () => {
    expect(messagesFor({ days: "0", staffSeats: "1" })).toContain("Use between 1 and 365 days.");
    expect(messagesFor({ days: "366", staffSeats: "1" })).toContain("Use between 1 and 365 days.");
  });

  it("rejects staff seats outside 1 to 50", () => {
    const expected = "Use between 1 and 50 staff seats.";
    expect(messagesFor({ days: "30", staffSeats: "0" })).toContain(expected);
    expect(messagesFor({ days: "30", staffSeats: "51" })).toContain(expected);
  });

  it("rejects decimals and negatives", () => {
    const expected = "Use a whole number with no decimals or minus sign.";
    expect(messagesFor({ days: "1.5", staffSeats: "1" })).toContain(expected);
    expect(messagesFor({ days: "-5", staffSeats: "1" })).toContain(expected);
    expect(messagesFor({ days: "30", staffSeats: "2.5" })).toContain(expected);
  });
});
