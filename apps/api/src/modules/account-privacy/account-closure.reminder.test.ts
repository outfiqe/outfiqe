import { addDays } from "date-fns/addDays";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { signPurposeToken } from "#lib/purpose-token.utils.js";

import { accountClosureReminderService } from "./account-closure.reminder.js";
import { accountClosureRepository } from "./account-closure.repository.js";
import { REOPEN_REMINDER_LEAD_DAYS } from "./account-privacy.constants.js";

const { sendEmailMock } = vi.hoisted(() => ({ sendEmailMock: vi.fn() }));

vi.mock("#config/env.config.js", () => ({ env: { FRONTEND_URL: "https://outfiqe.test" } }));
vi.mock("#lib/purpose-token.utils.js", () => ({ signPurposeToken: vi.fn(() => "signed-token") }));

vi.mock("#lib/email.utils.js", () => ({ sendEmail: sendEmailMock }));
vi.mock("./account-closure.repository.js", () => ({
  accountClosureRepository: {
    listDueForReopenReminder: vi.fn(),
    claimReopenReminder: vi.fn(),
    releaseReopenReminder: vi.fn(),
  },
}));

const NOW = new Date("2026-12-20T10:00:00.000Z");
const CLOSURE_REQUEST_ID = "closure-1";
const HOURS_LEFT = 30;
const SECONDS_PER_HOUR = 3_600;
const MILLISECONDS_PER_SECOND = 1_000;

const reopenableUntil = new Date(
  NOW.getTime() + HOURS_LEFT * SECONDS_PER_HOUR * MILLISECONDS_PER_SECOND,
);
const dueReminder = {
  id: CLOSURE_REQUEST_ID,
  reopenableUntil,
  user: { email: "holder@outfiqe.test" },
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now: NOW });
  vi.mocked(accountClosureRepository.listDueForReopenReminder).mockResolvedValue([dueReminder]);
  vi.mocked(accountClosureRepository.claimReopenReminder).mockResolvedValue(true);
  sendEmailMock.mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("accountClosureReminderService.sendDueReminders", () => {
  it("looks for closures ending within the lead window", async () => {
    await accountClosureReminderService.sendDueReminders(NOW);

    expect(accountClosureRepository.listDueForReopenReminder).toHaveBeenCalledWith(
      expect.objectContaining({ now: NOW, windowEnd: addDays(NOW, REOPEN_REMINDER_LEAD_DAYS) }),
    );
  });

  it("emails a reopen link that expires when the reopen window ends", async () => {
    await accountClosureReminderService.sendDueReminders(NOW);

    const { to, body } = sendEmailMock.mock.lastCall?.[0] ?? {};
    expect(to).toBe(dueReminder.user.email);
    expect(body).toContain("token=signed-token");
    expect(signPurposeToken).toHaveBeenCalledWith(
      expect.objectContaining({ sub: CLOSURE_REQUEST_ID }),
      `${HOURS_LEFT * SECONDS_PER_HOUR}s`,
    );
  });

  it("sends nothing when another run already claimed the reminder", async () => {
    vi.mocked(accountClosureRepository.claimReopenReminder).mockResolvedValue(false);

    await accountClosureReminderService.sendDueReminders(NOW);

    expect(sendEmailMock).not.toHaveBeenCalled();
    expect(accountClosureRepository.releaseReopenReminder).not.toHaveBeenCalled();
  });

  it("releases the claim when the email is not delivered", async () => {
    sendEmailMock.mockResolvedValue(false);

    await accountClosureReminderService.sendDueReminders(NOW);

    expect(accountClosureRepository.releaseReopenReminder).toHaveBeenCalledWith(
      CLOSURE_REQUEST_ID,
      NOW,
    );
  });

  it("releases the claim when sending throws", async () => {
    sendEmailMock.mockRejectedValue(new Error("smtp down"));

    await accountClosureReminderService.sendDueReminders(NOW);

    expect(accountClosureRepository.releaseReopenReminder).toHaveBeenCalledWith(
      CLOSURE_REQUEST_ID,
      NOW,
    );
  });
});
