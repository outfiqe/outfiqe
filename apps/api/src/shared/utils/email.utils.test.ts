import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { maskEmailAddress } from "./email-mask.utils.js";

const envMock = {
  env: {
    MAIL_FROM: "noreply@outfiqe.com",
    RESEND_API_KEY: "re_test_key" as string | undefined,
    SMTP_HOST: undefined as string | undefined,
    SMTP_PORT: undefined as number | undefined,
    SMTP_SECURE: undefined as boolean | undefined,
    SMTP_USER: undefined as string | undefined,
    SMTP_PASS: undefined as string | undefined,
  },
};

const appEnvMock = { IS_DEPLOYED: false };

const loggerMock = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

vi.mock("#config/env.config.js", () => envMock);
vi.mock("#config/app-env.js", () => appEnvMock);
vi.mock("./winston.utils.js", () => ({ default: loggerMock }));

const { sendEmail } = await import("./email.utils.js");

const message = {
  to: "someone@outfiqe.test",
  subject: "Hello",
  body: "Body text",
  html: "<p>Body</p>",
};

beforeEach(() => {
  envMock.env.RESEND_API_KEY = "re_test_key";
  appEnvMock.IS_DEPLOYED = false;
  loggerMock.info.mockClear();
  loggerMock.warn.mockClear();
  loggerMock.error.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sendEmail", () => {
  it("drops the message to the Resend API when RESEND_API_KEY is set", async () => {
    let capturedInit: RequestInit | undefined;
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      capturedInit = init;
      return Promise.resolve({ ok: true, text: () => Promise.resolve("") } as Response);
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(sendEmail(message)).resolves.toBe(true);

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.resend.com/emails",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer re_test_key" }),
      }),
    );
    expect(capturedInit).toBeDefined();
    expect(JSON.parse(String(capturedInit?.body))).toMatchObject({
      from: "noreply@outfiqe.com",
      to: message.to,
      subject: message.subject,
      text: message.body,
      html: message.html,
    });
    expect(loggerMock.error).not.toHaveBeenCalled();
  });

  it("logs the failure instead of throwing when Resend rejects the request", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 422,
          text: () => Promise.resolve("bad from"),
        } as Response),
      ),
    );

    await expect(sendEmail(message)).resolves.toBe(false);
    expect(loggerMock.error).toHaveBeenCalledWith(expect.stringContaining("Email send failed"));
  });

  it("logs a masked recipient address when delivery fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error("network down"))),
    );

    await sendEmail(message);

    const [loggedFailure] = loggerMock.error.mock.calls[0] ?? [];
    expect(loggedFailure).toContain(`to=${maskEmailAddress(message.to)}`);
    expect(loggedFailure).not.toContain(message.to);
  });

  it("falls back to the console stub when no transport is configured", async () => {
    envMock.env.RESEND_API_KEY = undefined;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(sendEmail(message)).resolves.toBe(true);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(loggerMock.warn).toHaveBeenCalledOnce();
    expect(loggerMock.info).toHaveBeenCalledWith(expect.stringContaining(message.body));
  });

  it("keeps the body and recipient out of the logs on a deployment with no transport", async () => {
    envMock.env.RESEND_API_KEY = undefined;
    appEnvMock.IS_DEPLOYED = true;

    await expect(sendEmail(message)).resolves.toBe(false);

    const loggedLines = [loggerMock.info, loggerMock.warn, loggerMock.error]
      .flatMap((logMock) => logMock.mock.calls.flat())
      .join("\n");
    expect(loggedLines).toContain(message.subject);
    expect(loggedLines).not.toContain(message.body);
    expect(loggedLines).not.toContain(message.to);
  });
});
