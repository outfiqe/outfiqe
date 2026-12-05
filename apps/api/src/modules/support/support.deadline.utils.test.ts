import { addDays } from "date-fns/addDays";
import { describe, expect, it } from "vitest";

import { SupportCategory, SupportStatus } from "#generated/prisma/enums.js";

import { toResponseDeadline } from "./support.deadline.utils.js";

const createdAt = new Date("2026-01-01T00:00:00.000Z");
const complaint = { category: SupportCategory.ORDER_ISSUE, status: SupportStatus.OPEN, createdAt };

describe("toResponseDeadline", () => {
  it("is due fifteen days after the complaint was made", () => {
    expect(toResponseDeadline(complaint, createdAt)).toEqual({
      responseDueAt: "2026-01-16T00:00:00.000Z",
      isResponseOverdue: false,
    });
  });

  it("is overdue only after the due date", () => {
    expect(toResponseDeadline(complaint, addDays(createdAt, 15)).isResponseOverdue).toBe(false);
    expect(toResponseDeadline(complaint, addDays(createdAt, 16)).isResponseOverdue).toBe(true);
  });

  it.each([SupportStatus.RESOLVED, SupportStatus.CLOSED])("is not overdue once %s", (status) => {
    expect(toResponseDeadline({ ...complaint, status }, addDays(createdAt, 30))).toMatchObject({
      isResponseOverdue: false,
    });
  });

  it("gives no due date to a request that is not a complaint", () => {
    expect(
      toResponseDeadline(
        { ...complaint, category: SupportCategory.FEEDBACK },
        addDays(createdAt, 30),
      ),
    ).toEqual({ responseDueAt: null, isResponseOverdue: false });
  });
});
