import { addDays } from "date-fns/addDays";
import { subDays } from "date-fns/subDays";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { AccountClosureStatus, AccountStatus } from "#generated/prisma/enums.js";
import { closeAccountWithPassword } from "#testing/integration/erasure-fixtures.js";
import { createSignedInUser } from "#testing/integration/policy-fixtures.js";
import { testApp } from "#testing/integration/test-app.js";

import { accountClosureReminderService } from "./account-closure.reminder.js";

const { sendEmailMock } = vi.hoisted(() => ({ sendEmailMock: vi.fn() }));

vi.mock("#lib/email.utils.js", () => ({ sendEmail: sendEmailMock }));

const REOPEN_TOKEN_PATTERN = /reopen-account\?token=([\w.-]+)/;
const INSIDE_LEAD_WINDOW_DAYS = 1;
const BEFORE_LEAD_WINDOW_DAYS = 4;
const PAST_WINDOW_DAYS = 1;
const CONCURRENT_RUNS = 3;
const ONE_SENT_EMAIL = 1;
const FAILED_THEN_RETRIED_SENDS = 2;

beforeEach(() => {
  sendEmailMock.mockReset();
  sendEmailMock.mockResolvedValue(true);
});

const closeAccountWithReopenEndingIn = async (daysLeft: number) => {
  const account = await createSignedInUser();
  const closed = await closeAccountWithPassword(account.authHeader);
  expect(closed.status).toBe(HTTP_STATUS.CREATED);
  const closureRequestId: string = closed.body.data.id;
  await prisma.accountClosureRequest.update({
    where: { id: closureRequestId },
    data: { reopenableUntil: addDays(new Date(), daysLeft) },
  });
  sendEmailMock.mockClear();
  return { ...account, closureRequestId };
};

const findClosure = (closureRequestId: string) =>
  prisma.accountClosureRequest.findUniqueOrThrow({ where: { id: closureRequestId } });

const readReminderToken = (): string => {
  const sentBody: string = sendEmailMock.mock.lastCall?.[0].body ?? "";
  const token = REOPEN_TOKEN_PATTERN.exec(sentBody)?.[1];
  if (!token) throw new Error("No reopen link was emailed");
  return token;
};

describe("the reopen reminder", () => {
  it("is sent once, to the account email, inside the lead window", async () => {
    const closed = await closeAccountWithReopenEndingIn(INSIDE_LEAD_WINDOW_DAYS);

    await accountClosureReminderService.sendDueReminders();
    await accountClosureReminderService.sendDueReminders();

    expect(sendEmailMock).toHaveBeenCalledTimes(ONE_SENT_EMAIL);
    expect(sendEmailMock.mock.lastCall?.[0].to).toBe(closed.email);
    expect((await findClosure(closed.closureRequestId)).reopenReminderSentAt).not.toBeNull();
  });

  it("is not sent before the lead window", async () => {
    const closed = await closeAccountWithReopenEndingIn(BEFORE_LEAD_WINDOW_DAYS);

    await accountClosureReminderService.sendDueReminders();

    expect(sendEmailMock).not.toHaveBeenCalled();
    expect((await findClosure(closed.closureRequestId)).reopenReminderSentAt).toBeNull();
  });

  it("is not sent after the reopen window ended", async () => {
    await closeAccountWithReopenEndingIn(-PAST_WINDOW_DAYS);

    await accountClosureReminderService.sendDueReminders();

    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it("is not sent once the account was reopened", async () => {
    const closed = await closeAccountWithReopenEndingIn(INSIDE_LEAD_WINDOW_DAYS);
    await prisma.accountClosureRequest.update({
      where: { id: closed.closureRequestId },
      data: { status: AccountClosureStatus.REOPENED, reopenedAt: new Date() },
    });
    await prisma.user.update({
      where: { id: closed.userId },
      data: { accountStatus: AccountStatus.ACTIVE },
    });

    await accountClosureReminderService.sendDueReminders();

    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it("is not sent when the closure was cancelled", async () => {
    const closed = await closeAccountWithReopenEndingIn(INSIDE_LEAD_WINDOW_DAYS);
    await prisma.accountClosureRequest.update({
      where: { id: closed.closureRequestId },
      data: { status: AccountClosureStatus.CANCELLED },
    });

    await accountClosureReminderService.sendDueReminders();

    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it("is not sent once erasure has claimed the account", async () => {
    const closed = await closeAccountWithReopenEndingIn(INSIDE_LEAD_WINDOW_DAYS);
    await prisma.accountClosureRequest.update({
      where: { id: closed.closureRequestId },
      data: { erasureClaimedAt: subDays(new Date(), PAST_WINDOW_DAYS) },
    });

    await accountClosureReminderService.sendDueReminders();

    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it("is retried on the next run after a delivery failure", async () => {
    const closed = await closeAccountWithReopenEndingIn(INSIDE_LEAD_WINDOW_DAYS);
    sendEmailMock.mockResolvedValueOnce(false);

    await accountClosureReminderService.sendDueReminders();
    expect((await findClosure(closed.closureRequestId)).reopenReminderSentAt).toBeNull();

    await accountClosureReminderService.sendDueReminders();

    expect(sendEmailMock).toHaveBeenCalledTimes(FAILED_THEN_RETRIED_SENDS);
    expect((await findClosure(closed.closureRequestId)).reopenReminderSentAt).not.toBeNull();
  });

  it("is sent once when runs overlap", async () => {
    await closeAccountWithReopenEndingIn(INSIDE_LEAD_WINDOW_DAYS);

    await Promise.all(
      Array.from({ length: CONCURRENT_RUNS }, () =>
        accountClosureReminderService.sendDueReminders(),
      ),
    );

    expect(sendEmailMock).toHaveBeenCalledTimes(ONE_SENT_EMAIL);
  });

  it("carries a link that reopens the account", async () => {
    const closed = await closeAccountWithReopenEndingIn(INSIDE_LEAD_WINDOW_DAYS);
    await accountClosureReminderService.sendDueReminders();

    const reopened = await request(testApp)
      .post("/api/account/reopen")
      .send({ token: readReminderToken() });

    expect(reopened.status).toBe(HTTP_STATUS.OK);
    const { accountStatus } = await prisma.user.findUniqueOrThrow({ where: { id: closed.userId } });
    expect(accountStatus).toBe(AccountStatus.ACTIVE);
  });
});
