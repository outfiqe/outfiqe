import { beforeEach, describe, expect, it, vi } from "vitest";

import { signPurposeToken } from "#lib/purpose-token.utils.js";

import {
  buildReopenLink,
  formatReopenDate,
  sendAccountReopenedEmail,
  sendClosureCodeEmail,
  sendClosureRequestDeclinedEmail,
  sendClosureRequestReceivedEmail,
  sendReopenEmailAfterClosure,
} from "./account-closure.emails.js";

const { sendEmailMock } = vi.hoisted(() => ({ sendEmailMock: vi.fn() }));

vi.mock("#config/env.config.js", () => ({ env: { FRONTEND_URL: "https://outfiqe.test" } }));
vi.mock("#lib/purpose-token.utils.js", () => ({ signPurposeToken: vi.fn(() => "signed-token") }));
vi.mock("#lib/email.utils.js", () => ({ sendEmail: sendEmailMock }));

const HOLDER_EMAIL = "holder@outfiqe.test";
const CLOSURE_REQUEST_ID = "closure-1";
const NOW = new Date("2026-12-20T10:00:00.000Z");
const SECONDS_LEFT = 90;
const reopenableUntil = new Date(NOW.getTime() + SECONDS_LEFT * 1_000);

beforeEach(() => {
  vi.clearAllMocks();
  sendEmailMock.mockResolvedValue(true);
});

describe("buildReopenLink", () => {
  it("signs a token that lasts until the reopen deadline", () => {
    const link = buildReopenLink(CLOSURE_REQUEST_ID, reopenableUntil, NOW);

    expect(link).toBe("https://outfiqe.test/reopen-account?token=signed-token");
    expect(signPurposeToken).toHaveBeenCalledWith(
      expect.objectContaining({ sub: CLOSURE_REQUEST_ID }),
      `${SECONDS_LEFT}s`,
    );
  });

  it("never signs a token with a lifetime below one second", () => {
    buildReopenLink(CLOSURE_REQUEST_ID, NOW, reopenableUntil);

    expect(signPurposeToken).toHaveBeenCalledWith(expect.anything(), "1s");
  });
});

describe("formatReopenDate", () => {
  it("names the day in Nepal time, not server time", () => {
    const lateEveningUtc = new Date("2026-12-20T20:00:00.000Z");

    expect(formatReopenDate(lateEveningUtc)).toBe("21 December 2026");
  });
});

describe("sendReopenEmailAfterClosure", () => {
  it("states the deletion date and carries the reopen link in the plain text", async () => {
    await sendReopenEmailAfterClosure(HOLDER_EMAIL, CLOSURE_REQUEST_ID, reopenableUntil);

    const { to, body, html } = sendEmailMock.mock.lastCall?.[0] ?? {};
    expect(to).toBe(HOLDER_EMAIL);
    expect(body).toContain("20 December 2026");
    expect(body).toContain("https://outfiqe.test/reopen-account?token=signed-token");
    expect(html).toContain("permanently deleted on 20 December 2026");
  });

  it.each([
    { label: "is not delivered", failEmail: () => sendEmailMock.mockResolvedValue(false) },
    { label: "throws", failEmail: () => sendEmailMock.mockRejectedValue(new Error("smtp down")) },
  ])("does not throw when the email $label", async ({ failEmail }) => {
    failEmail();

    await expect(
      sendReopenEmailAfterClosure(HOLDER_EMAIL, CLOSURE_REQUEST_ID, reopenableUntil),
    ).resolves.toBeUndefined();
  });
});

describe("sendClosureRequestReceivedEmail", () => {
  it("links the privacy settings where the request can be withdrawn", async () => {
    await sendClosureRequestReceivedEmail(HOLDER_EMAIL, CLOSURE_REQUEST_ID);

    const { to, subject, body } = sendEmailMock.mock.lastCall?.[0] ?? {};
    expect(to).toBe(HOLDER_EMAIL);
    expect(subject).toBe("We've received your request to close your Outfiqe account");
    expect(body).toContain("https://outfiqe.test/settings/privacy");
  });
});

describe("sendClosureRequestDeclinedEmail", () => {
  it("includes the staff note in both the text and the escaped html", async () => {
    await sendClosureRequestDeclinedEmail(HOLDER_EMAIL, CLOSURE_REQUEST_ID, "<i>Open dispute</i>");

    const { body, html } = sendEmailMock.mock.lastCall?.[0] ?? {};
    expect(body).toContain("<i>Open dispute</i>");
    expect(html).toContain("&lt;i&gt;Open dispute&lt;/i&gt;");
    expect(html).not.toContain("<i>Open dispute</i>");
  });

  it("sends without a note line when staff gave none", async () => {
    await sendClosureRequestDeclinedEmail(HOLDER_EMAIL, CLOSURE_REQUEST_ID, null);

    const { body } = sendEmailMock.mock.lastCall?.[0] ?? {};
    expect(body).not.toContain("Note from our team");
  });
});

describe("sendAccountReopenedEmail", () => {
  it("links sign-in and warns to change the password", async () => {
    await sendAccountReopenedEmail(HOLDER_EMAIL, CLOSURE_REQUEST_ID);

    const { to, subject, body } = sendEmailMock.mock.lastCall?.[0] ?? {};
    expect(to).toBe(HOLDER_EMAIL);
    expect(subject).toBe("Your Outfiqe account was reopened");
    expect(body).toContain("https://outfiqe.test/login");
    expect(body).toContain("change your password now");
  });
});

describe("sendClosureCodeEmail", () => {
  it("sends the code with its lifetime in both the text and the html", async () => {
    await sendClosureCodeEmail(HOLDER_EMAIL, "048213");

    const { to, subject, body, html } = sendEmailMock.mock.lastCall?.[0] ?? {};
    expect(to).toBe(HOLDER_EMAIL);
    expect(subject).toBe("Your Outfiqe account closure code");
    expect(body).toContain("048213");
    expect(body).toContain("expires in 10 minutes");
    expect(html).toContain("048213");
  });

  it("fails with a generic error when the email cannot be delivered", async () => {
    sendEmailMock.mockResolvedValue(false);

    await expect(sendClosureCodeEmail(HOLDER_EMAIL, "048213")).rejects.toMatchObject({
      code: "CLOSURE_CODE_UNAVAILABLE",
    });
  });
});
