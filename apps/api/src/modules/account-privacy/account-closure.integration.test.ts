import { subDays } from "date-fns/subDays";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { EMAILED_CODE_MAX_ATTEMPTS } from "#constants/emailed-code.constants.js";
import { TokenPurpose } from "#constants/enums/auth.enum.js";
import { EmailedCodePurpose } from "#constants/enums/emailed-code.enum.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  AccountClosureSource,
  AccountClosureStatus,
  AccountStatus,
  BrandRole,
  UserRole,
} from "#generated/prisma/enums.js";
import { issueTokens } from "#modules/auth/auth.tokens.js";
import { redis } from "#redis/redis.client.js";
import { redisKeys } from "#redis/redis.keys.js";
import {
  CSRF_HEADER_NAME,
  csrfCookie,
  DEFAULT_TEST_PASSWORD,
  insertRefreshToken,
  mintPurposeToken,
  TEST_CSRF_TOKEN,
} from "#test/integration/auth-fixtures.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import { seedClosureCode, TEST_CLOSURE_CODE } from "#test/integration/closure-code-fixtures.js";
import { createOrder } from "#test/integration/order-fixtures.js";
import { createSignedInUser } from "#test/integration/policy-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

import { formatReopenDate } from "./account-closure.emails.js";

const { sendEmailMock } = vi.hoisted(() => ({ sendEmailMock: vi.fn() }));

vi.mock("#lib/email.utils.js", () => ({ sendEmail: sendEmailMock }));

const REOPEN_TOKEN_PATTERN = /reopen-account\?token=([\w.-]+)/;
const PAST_REOPEN_WINDOW_DAYS = 8;
const INSIDE_RETURN_WINDOW_DAYS = 1;
const PAST_RETURN_WINDOW_DAYS = 8;

beforeEach(() => {
  sendEmailMock.mockReset();
  sendEmailMock.mockResolvedValue(true);
});

const requestClosure = async ({ userId, authHeader }: { userId: string; authHeader: string }) => {
  await seedClosureCode(userId);
  return request(testApp)
    .post("/api/account/closure-request")
    .set("Authorization", authHeader)
    .send({ reason: "No longer needed", code: TEST_CLOSURE_CODE });
};

const askForClosureCode = (authHeader: string, body: { password?: string }) =>
  request(testApp).post("/api/account/closure-code").set("Authorization", authHeader).send(body);

const completeClosure = (requestId: string, authHeader: string) =>
  request(testApp)
    .post(`/api/platform/account-closure-requests/${requestId}/complete`)
    .set("Authorization", authHeader)
    .send({ note: "Confirmed with the account holder" });

const reopenAccount = (token: string) =>
  request(testApp).post("/api/account/reopen").send({ token });

const signIn = (email: string) =>
  request(testApp).post("/api/auth/login").send({ email, password: DEFAULT_TEST_PASSWORD });

const readEmailedReopenToken = (): string => {
  const sentBody: string = sendEmailMock.mock.lastCall?.[0].body ?? "";
  const token = REOPEN_TOKEN_PATTERN.exec(sentBody)?.[1];
  if (!token) throw new Error("No reopen link was emailed");
  return token;
};

const findSentEmailsTo = (address: string) =>
  sendEmailMock.mock.calls.map(([email]) => email).filter(({ to }) => to === address);

const cancelOwnClosure = (authHeader: string) =>
  request(testApp).delete("/api/account/closure-request").set("Authorization", authHeader);

const declineClosure = (requestId: string, authHeader: string, body: { note?: string }) =>
  request(testApp)
    .post(`/api/platform/account-closure-requests/${requestId}/cancel`)
    .set("Authorization", authHeader)
    .send(body);

const findAccountStatus = async (userId: string) => {
  const { accountStatus } = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return accountStatus;
};

const findClosureRequest = (requestId: string) =>
  prisma.accountClosureRequest.findUniqueOrThrow({ where: { id: requestId } });

const createDeliveredOrder = async (userId: string, daysAgo: number) => {
  const { id } = await createOrder(userId, "DELIVERED");
  await prisma.order.update({
    where: { id },
    data: { deliveredAt: subDays(new Date(), daysAgo) },
  });
};

describe("self-service account closure", () => {
  it("closes a customer account at once, keeping its records", async () => {
    const holder = await createSignedInUser();
    const refreshToken = await insertRefreshToken(holder.userId);

    const options = await request(testApp)
      .get("/api/account/closure-options")
      .set("Authorization", holder.authHeader);
    const closed = await requestClosure(holder);
    const repeated = await requestClosure(holder);

    expect(options.body.data).toEqual({
      closureRoute: "IMMEDIATE",
      requiresPassword: true,
      smallBalance: null,
    });
    expect(closed.status).toBe(HTTP_STATUS.CREATED);
    expect(closed.body.data).toMatchObject({ status: AccountClosureStatus.COMPLETED });
    expect(repeated.status).toBe(HTTP_STATUS.OK);
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect(sendEmailMock.mock.lastCall?.[0]).toMatchObject({
      to: holder.email,
      subject: "Your Outfiqe account is scheduled for deletion",
    });
    const { reopenableUntil } = await findClosureRequest(closed.body.data.id);
    expect(sendEmailMock.mock.lastCall?.[0].body).toContain(
      formatReopenDate(reopenableUntil ?? new Date()),
    );

    const user = await prisma.user.findUniqueOrThrow({ where: { id: holder.userId } });
    expect(user).toMatchObject({
      accountStatus: AccountStatus.CLOSURE_REQUESTED,
      email: holder.email,
    });
    expect(await prisma.refreshToken.count({ where: { userId: holder.userId } })).toBe(0);

    const login = await signIn(holder.email);
    const refresh = await request(testApp)
      .post("/api/auth/refresh")
      .set("Cookie", [`refresh_token=${refreshToken}`, csrfCookie()])
      .set(CSRF_HEADER_NAME, TEST_CSRF_TOKEN);

    expect(login.body.code).toBe("ACCOUNT_CLOSED");
    expect(refresh.status).toBe(HTTP_STATUS.UNAUTHORIZED);
    await expect(issueTokens(user)).rejects.toMatchObject({ code: "ACCOUNT_CLOSED" });
  });

  it("reopens from the emailed link exactly once", async () => {
    const holder = await createSignedInUser();
    const { body } = await requestClosure(holder);
    const token = readEmailedReopenToken();

    const reopened = await reopenAccount(token);
    const repeated = await reopenAccount(token);

    expect(reopened.status).toBe(HTTP_STATUS.OK);
    expect(repeated.body.code).toBe("REOPEN_LINK_INVALID");
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.ACTIVE);
    expect((await signIn(holder.email)).status).toBe(HTTP_STATUS.OK);
    const closureRequest = await findClosureRequest(body.data.id);
    expect(closureRequest.status).toBe(AccountClosureStatus.REOPENED);
    expect(closureRequest.reopenedAt).not.toBeNull();
    const confirmations = findSentEmailsTo(holder.email).filter(
      ({ subject }) => subject === "Your Outfiqe account was reopened",
    );
    expect(confirmations).toHaveLength(1);
  });

  it("sends no confirmation when the reopen link is rejected", async () => {
    const holder = await createSignedInUser();
    await requestClosure(holder);
    sendEmailMock.mockClear();

    await reopenAccount("not-a-token");

    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it("still reopens the account when the confirmation email cannot be sent", async () => {
    const holder = await createSignedInUser();
    await requestClosure(holder);
    const token = readEmailedReopenToken();
    sendEmailMock.mockRejectedValue(new Error("mail server down"));

    const reopened = await reopenAccount(token);

    expect(reopened.status).toBe(HTTP_STATUS.OK);
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.ACTIVE);
  });

  it("makes the closure permanent once the window has passed", async () => {
    const holder = await createSignedInUser();
    const { body } = await requestClosure(holder);
    await prisma.accountClosureRequest.update({
      where: { id: body.data.id },
      data: {
        resolvedAt: subDays(new Date(), PAST_REOPEN_WINDOW_DAYS),
        reopenableUntil: subDays(new Date(), 1),
      },
    });

    const response = await reopenAccount(readEmailedReopenToken());

    expect(response.body.code).toBe("REOPEN_LINK_INVALID");
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.CLOSURE_REQUESTED);
  });

  it("rejects links that are forged, expired or meant for something else", async () => {
    const holder = await createSignedInUser();
    const { body } = await requestClosure(holder);

    const responses = await Promise.all(
      [
        "not-a-token",
        mintPurposeToken(body.data.id, TokenPurpose.ACCOUNT_REOPEN, "-1h"),
        mintPurposeToken(body.data.id, TokenPurpose.PASSWORD_RESET),
      ].map(reopenAccount),
    );

    expect(responses.map((response) => response.body.code)).toEqual([
      "REOPEN_LINK_INVALID",
      "REOPEN_LINK_INVALID",
      "REOPEN_LINK_INVALID",
    ]);
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.CLOSURE_REQUESTED);
  });

  it("sends the reopen email only after the account has closed", async () => {
    const holder = await createSignedInUser();
    const statusWhenSent: AccountStatus[] = [];
    sendEmailMock.mockImplementation(async () => {
      statusWhenSent.push(await findAccountStatus(holder.userId));
      return true;
    });

    const response = await requestClosure(holder);

    expect(response.status).toBe(HTTP_STATUS.CREATED);
    expect(statusWhenSent).toEqual([AccountStatus.CLOSURE_REQUESTED]);
  });

  it.each([
    { label: "is not delivered", failEmail: () => sendEmailMock.mockResolvedValue(false) },
    {
      label: "throws",
      failEmail: () => sendEmailMock.mockRejectedValue(new Error("mail server down")),
    },
  ])("still closes the account when the reopen email $label", async ({ failEmail }) => {
    const holder = await createSignedInUser();
    failEmail();

    const response = await requestClosure(holder);

    expect(response.status).toBe(HTTP_STATUS.CREATED);
    expect(response.body.data).toMatchObject({ status: AccountClosureStatus.COMPLETED });
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.CLOSURE_REQUESTED);
  });

  it("names what still has to be settled and leaves the account open", async () => {
    const holder = await createSignedInUser();
    await createOrder(holder.userId, "SHIPPED");
    await createDeliveredOrder(holder.userId, INSIDE_RETURN_WINDOW_DAYS);

    const response = await requestClosure(holder);

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(response.body.code).toBe("CLOSURE_BLOCKED");
    expect(response.body.details).toEqual({
      reasons: ["OPEN_ORDERS", "RECENT_DELIVERIES"],
    });
    expect(sendEmailMock).not.toHaveBeenCalled();
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.ACTIVE);
  });

  it("waits until a delivery is out of its return window", async () => {
    const holder = await createSignedInUser();
    await createDeliveredOrder(holder.userId, INSIDE_RETURN_WINDOW_DAYS);

    const response = await requestClosure(holder);

    expect(response.body.code).toBe("CLOSURE_BLOCKED");
    expect(response.body.details).toEqual({ reasons: ["RECENT_DELIVERIES"] });
    expect(sendEmailMock).not.toHaveBeenCalled();
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.ACTIVE);
  });

  it("closes once the return window of every delivery has passed", async () => {
    const holder = await createSignedInUser();
    await createDeliveredOrder(holder.userId, PAST_RETURN_WINDOW_DAYS);

    const response = await requestClosure(holder);

    expect(response.status).toBe(HTTP_STATUS.CREATED);
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.CLOSURE_REQUESTED);
  });

  it.each([
    [{}, HTTP_STATUS.BAD_REQUEST, "PASSWORD_REQUIRED"],
    [{ password: "not-the-password" }, HTTP_STATUS.FORBIDDEN, "INVALID_CURRENT_PASSWORD"],
  ])("sends no code on the body %o", async (body, status, code) => {
    const holder = await createSignedInUser();

    const response = await askForClosureCode(holder.authHeader, body);

    expect(response.status).toBe(status);
    expect(response.body.code).toBe(code);
    expect(sendEmailMock).not.toHaveBeenCalled();
    expect(
      await redis.get(redisKeys.emailedCode(EmailedCodePurpose.ACCOUNT_CLOSURE, holder.userId)),
    ).toBeNull();
  });

  it("emails a six-digit code after the password is confirmed, and closes with that code", async () => {
    const holder = await createSignedInUser();

    const sent = await askForClosureCode(holder.authHeader, { password: DEFAULT_TEST_PASSWORD });
    const emailedCode = /\b(\d{6})\b/.exec(sendEmailMock.mock.lastCall?.[0].body ?? "")?.[1];
    const closed = await request(testApp)
      .post("/api/account/closure-request")
      .set("Authorization", holder.authHeader)
      .send({ code: emailedCode });

    expect(sent.status).toBe(HTTP_STATUS.OK);
    expect(sendEmailMock.mock.calls[0]?.[0]).toMatchObject({
      to: holder.email,
      subject: "Your Outfiqe account closure code",
    });
    expect(closed.status).toBe(HTTP_STATUS.CREATED);
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.CLOSURE_REQUESTED);
    expect(
      await redis.get(redisKeys.emailedCode(EmailedCodePurpose.ACCOUNT_CLOSURE, holder.userId)),
    ).toBeNull();
  });

  it("makes the account holder wait before asking for another code", async () => {
    const holder = await createSignedInUser();

    await askForClosureCode(holder.authHeader, { password: DEFAULT_TEST_PASSWORD });
    const second = await askForClosureCode(holder.authHeader, { password: DEFAULT_TEST_PASSWORD });

    expect(second.status).toBe(HTTP_STATUS.TOO_MANY_REQUESTS);
    expect(second.body.code).toBe("CLOSURE_CODE_COOLDOWN");
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
  });

  it("tells the holder when the code email could not be sent and lets them retry at once", async () => {
    const holder = await createSignedInUser();
    sendEmailMock.mockResolvedValueOnce(false);

    const failed = await askForClosureCode(holder.authHeader, { password: DEFAULT_TEST_PASSWORD });
    const retried = await askForClosureCode(holder.authHeader, { password: DEFAULT_TEST_PASSWORD });

    expect(failed.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
    expect(failed.body.code).toBe("CLOSURE_CODE_UNAVAILABLE");
    expect(retried.status).toBe(HTTP_STATUS.OK);
  });

  it("does not close without a valid code", async () => {
    const holder = await createSignedInUser();

    const response = await request(testApp)
      .post("/api/account/closure-request")
      .set("Authorization", holder.authHeader)
      .send({});

    expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.ACTIVE);
  });

  it("rejects a wrong code and an expired one", async () => {
    const holder = await createSignedInUser();
    await seedClosureCode(holder.userId);

    const wrong = await request(testApp)
      .post("/api/account/closure-request")
      .set("Authorization", holder.authHeader)
      .send({ code: "000000" });
    await redis.del(redisKeys.emailedCode(EmailedCodePurpose.ACCOUNT_CLOSURE, holder.userId));
    const expired = await request(testApp)
      .post("/api/account/closure-request")
      .set("Authorization", holder.authHeader)
      .send({ code: TEST_CLOSURE_CODE });

    expect(wrong.body.code).toBe("CLOSURE_CODE_INVALID");
    expect(expired.body.code).toBe("CLOSURE_CODE_INVALID");
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.ACTIVE);
  });

  it("burns the code after five wrong attempts, even if the right code follows", async () => {
    const holder = await createSignedInUser();
    await seedClosureCode(holder.userId);
    const submitCode = (code: string) =>
      request(testApp)
        .post("/api/account/closure-request")
        .set("Authorization", holder.authHeader)
        .send({ code });

    for (let attempt = 1; attempt < EMAILED_CODE_MAX_ATTEMPTS; attempt += 1) {
      expect((await submitCode("000000")).body.code).toBe("CLOSURE_CODE_INVALID");
    }
    const burning = await submitCode("000000");
    const afterBurn = await submitCode(TEST_CLOSURE_CODE);

    expect(burning.body.code).toBe("CLOSURE_CODE_TOO_MANY_ATTEMPTS");
    expect(afterBurn.status).toBe(HTTP_STATUS.TOO_MANY_REQUESTS);
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.ACTIVE);
  });

  it("needs only the emailed code, not a password, for an account without one", async () => {
    const holder = await createSignedInUser();
    await prisma.user.update({ where: { id: holder.userId }, data: { passwordHash: null } });

    const options = await request(testApp)
      .get("/api/account/closure-options")
      .set("Authorization", holder.authHeader);
    const sent = await askForClosureCode(holder.authHeader, {});
    const emailedCode = /\b(\d{6})\b/.exec(sendEmailMock.mock.lastCall?.[0].body ?? "")?.[1];
    const closed = await request(testApp)
      .post("/api/account/closure-request")
      .set("Authorization", holder.authHeader)
      .send({ code: emailedCode });

    expect(options.body.data).toEqual({
      closureRoute: "IMMEDIATE",
      requiresPassword: false,
      smallBalance: null,
    });
    expect(sent.status).toBe(HTTP_STATUS.OK);
    expect(closed.status).toBe(HTTP_STATUS.CREATED);
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.CLOSURE_REQUESTED);
  });

  it.each([AccountStatus.ERASURE_PENDING, AccountStatus.ERASED])(
    "has no way back from %s",
    async (accountStatus) => {
      const holder = await createSignedInUser();
      await requestClosure(holder);
      const reopenToken = readEmailedReopenToken();
      await prisma.user.update({ where: { id: holder.userId }, data: { accountStatus } });
      sendEmailMock.mockClear();

      const reopened = await reopenAccount(reopenToken);
      const login = await signIn(holder.email);
      const forgotten = await request(testApp)
        .post("/api/auth/forgot-password")
        .send({ email: holder.email });
      const reset = await request(testApp)
        .post("/api/auth/reset-password")
        .send({
          token: mintPurposeToken(holder.userId, TokenPurpose.PASSWORD_RESET),
          password: "a-brand-new-Passphrase-91",
          confirmPassword: "a-brand-new-Passphrase-91",
        });

      expect(reopened.body.code).toBe("REOPEN_LINK_INVALID");
      expect(login.body.code).toBe("ACCOUNT_CLOSED");
      expect(forgotten.status).toBe(HTTP_STATUS.OK);
      expect(sendEmailMock).not.toHaveBeenCalled();
      expect(reset.body.code).toBe("INVALID_TOKEN");
      expect(await findAccountStatus(holder.userId)).toBe(accountStatus);
    },
  );

  it("completes a request that was already waiting", async () => {
    const holder = await createSignedInUser();
    const waiting = await prisma.accountClosureRequest.create({
      data: {
        userId: holder.userId,
        source: AccountClosureSource.FACEBOOK_DATA_DELETION,
        confirmationCode: "waiting-code",
      },
    });

    const response = await requestClosure(holder);

    expect(response.body.data).toMatchObject({
      id: waiting.id,
      status: AccountClosureStatus.COMPLETED,
    });
    expect((await reopenAccount(readEmailedReopenToken())).status).toBe(HTTP_STATUS.OK);
  });
});

describe("account closure requests handled by the platform", () => {
  it("keeps one pending request that the account holder can cancel", async () => {
    const holder = await createSignedInUser(UserRole.BRAND_OWNER);

    const first = await requestClosure(holder);
    const repeated = await requestClosure(holder);
    const cancelled = await request(testApp)
      .delete("/api/account/closure-request")
      .set("Authorization", holder.authHeader);
    const latest = await request(testApp)
      .get("/api/account/closure-request")
      .set("Authorization", holder.authHeader);

    expect(first.status).toBe(HTTP_STATUS.CREATED);
    expect(first.body.data).toMatchObject({ status: AccountClosureStatus.PENDING });
    expect(repeated.status).toBe(HTTP_STATUS.OK);
    expect(repeated.body.data.id).toBe(first.body.data.id);
    expect(cancelled.status).toBe(HTTP_STATUS.OK);
    expect(latest.body.data).toMatchObject({ status: AccountClosureStatus.CANCELLED });
    expect(await prisma.accountClosureRequest.count({ where: { userId: holder.userId } })).toBe(1);
  });

  it("emails the request-received notice once, when the request is first filed", async () => {
    const holder = await createSignedInUser(UserRole.BRAND_OWNER);

    await requestClosure(holder);
    await requestClosure(holder);

    const received = findSentEmailsTo(holder.email);
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      subject: "We've received your request to close your Outfiqe account",
    });
  });

  it("still files the request when the received email cannot be sent", async () => {
    const holder = await createSignedInUser(UserRole.BRAND_OWNER);
    sendEmailMock.mockRejectedValue(new Error("mail server down"));

    const response = await requestClosure(holder);

    expect(response.status).toBe(HTTP_STATUS.CREATED);
    expect(response.body.data).toMatchObject({ status: AccountClosureStatus.PENDING });
  });

  it("emails nothing when the account holder withdraws their own request", async () => {
    const holder = await createSignedInUser(UserRole.BRAND_OWNER);
    await requestClosure(holder);
    sendEmailMock.mockClear();

    const cancelled = await cancelOwnClosure(holder.authHeader);

    expect(cancelled.status).toBe(HTTP_STATUS.OK);
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it("emails the staff note when the platform declines a request", async () => {
    const admin = await createAdminSession();
    const holder = await createSignedInUser(UserRole.BRAND_OWNER);
    const { body } = await requestClosure(holder);
    sendEmailMock.mockClear();

    const declined = await declineClosure(body.data.id, admin.authHeader, {
      note: "Please settle your <b>open dispute</b> first",
    });

    expect(declined.status).toBe(HTTP_STATUS.OK);
    const sent = findSentEmailsTo(holder.email);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      subject: "Your Outfiqe account closure request was not completed",
    });
    expect(sent[0].body).toContain("Please settle your <b>open dispute</b> first");
    expect(sent[0].html).toContain("Please settle your &lt;b&gt;open dispute&lt;/b&gt; first");
  });

  it("emails the decline without a note when staff gave none", async () => {
    const admin = await createAdminSession();
    const holder = await createSignedInUser(UserRole.BRAND_OWNER);
    const { body } = await requestClosure(holder);
    sendEmailMock.mockClear();

    await declineClosure(body.data.id, admin.authHeader, {});

    const [declinedEmail] = findSentEmailsTo(holder.email);
    expect(declinedEmail.body).not.toContain("Note from our team");
  });

  it("emails nothing when a request that is already resolved is declined again", async () => {
    const admin = await createAdminSession();
    const holder = await createSignedInUser(UserRole.BRAND_OWNER);
    const { body } = await requestClosure(holder);
    await declineClosure(body.data.id, admin.authHeader, {});
    sendEmailMock.mockClear();

    const repeated = await declineClosure(body.data.id, admin.authHeader, {});

    expect(repeated.status).toBe(HTTP_STATUS.CONFLICT);
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it("closes an active account on completion and emails a reopen link", async () => {
    const admin = await createAdminSession();
    const holder = await createSignedInUser(UserRole.BRAND_OWNER);
    const { body } = await requestClosure(holder);

    const queue = await request(testApp)
      .get("/api/platform/account-closure-requests?status=PENDING")
      .set("Authorization", admin.authHeader);
    const completed = await completeClosure(body.data.id, admin.authHeader);
    const repeated = await completeClosure(body.data.id, admin.authHeader);

    expect(queue.body.data.requests).toMatchObject([{ user: { id: holder.userId } }]);
    expect(completed.status).toBe(HTTP_STATUS.OK);
    expect(repeated.status).toBe(HTTP_STATUS.CONFLICT);
    expect(findSentEmailsTo(holder.email).map(({ subject }) => subject)).toEqual([
      "We've received your request to close your Outfiqe account",
      "Your Outfiqe account is scheduled for deletion",
    ]);
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.CLOSURE_REQUESTED);

    const audit = await prisma.platformAuditLog.findFirst({
      where: { targetId: body.data.id, actorUserId: admin.userId },
    });
    expect(audit).not.toBeNull();

    expect((await reopenAccount(readEmailedReopenToken())).status).toBe(HTTP_STATUS.OK);
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.ACTIVE);
  });

  it.each([AccountStatus.SUSPENDED, AccountStatus.BANNED])(
    "holds the request open and leaves a %s account as it is",
    async (accountStatus) => {
      const admin = await createAdminSession();
      const holder = await createSignedInUser();
      await prisma.user.update({ where: { id: holder.userId }, data: { accountStatus } });
      const { body } = await requestClosure(holder);
      sendEmailMock.mockClear();

      const completed = await completeClosure(body.data.id, admin.authHeader);
      const reopened = await reopenAccount(
        mintPurposeToken(body.data.id, TokenPurpose.ACCOUNT_REOPEN),
      );

      expect(completed.status).toBe(HTTP_STATUS.CONFLICT);
      expect(completed.body.code).toBe("CLOSURE_HELD_ACCOUNT_RESTRICTED");
      expect(sendEmailMock).not.toHaveBeenCalled();
      expect(reopened.body.code).toBe("REOPEN_LINK_INVALID");
      expect(await findAccountStatus(holder.userId)).toBe(accountStatus);
      expect(await findClosureRequest(body.data.id)).toMatchObject({
        status: AccountClosureStatus.PENDING,
        resolvedAt: null,
        reopenableUntil: null,
      });
    },
  );

  it("completes a held request once the suspension has ended", async () => {
    const admin = await createAdminSession();
    const holder = await createSignedInUser();
    await prisma.user.update({
      where: { id: holder.userId },
      data: { accountStatus: AccountStatus.SUSPENDED },
    });
    const { body } = await requestClosure(holder);
    const held = await completeClosure(body.data.id, admin.authHeader);
    await prisma.user.update({
      where: { id: holder.userId },
      data: { accountStatus: AccountStatus.ACTIVE },
    });

    const completed = await completeClosure(body.data.id, admin.authHeader);

    expect(held.body.code).toBe("CLOSURE_HELD_ACCOUNT_RESTRICTED");
    expect(completed.status).toBe(HTTP_STATUS.OK);
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.CLOSURE_REQUESTED);
    const { reopenableUntil } = await findClosureRequest(body.data.id);
    expect(reopenableUntil).not.toBeNull();
    expect((await reopenAccount(readEmailedReopenToken())).status).toBe(HTTP_STATUS.OK);
  });

  it("completes the closure even when the reopen email cannot be sent", async () => {
    const admin = await createAdminSession();
    const holder = await createSignedInUser(UserRole.BRAND_OWNER);
    const { body } = await requestClosure(holder);
    sendEmailMock.mockResolvedValue(false);

    const response = await completeClosure(body.data.id, admin.authHeader);

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.CLOSURE_REQUESTED);
    expect(await findClosureRequest(body.data.id)).toMatchObject({
      status: AccountClosureStatus.COMPLETED,
    });
  });

  it("sends the reopen email after staff complete the closure, not before", async () => {
    const admin = await createAdminSession();
    const holder = await createSignedInUser(UserRole.BRAND_OWNER);
    const { body } = await requestClosure(holder);
    const statusWhenSent: AccountStatus[] = [];
    sendEmailMock.mockImplementation(async () => {
      statusWhenSent.push(await findAccountStatus(holder.userId));
      return true;
    });

    await completeClosure(body.data.id, admin.authHeader);

    expect(statusWhenSent).toEqual([AccountStatus.CLOSURE_REQUESTED]);
  });

  it.each(["PLACED", "PACKED", "SHIPPED"] as const)(
    "does not complete a closure while an order is %s",
    async (fulfilmentStatus) => {
      const admin = await createAdminSession();
      const holder = await createSignedInUser(UserRole.BRAND_OWNER);
      await createOrder(holder.userId, fulfilmentStatus);
      const { body } = await requestClosure(holder);
      sendEmailMock.mockClear();

      const response = await completeClosure(body.data.id, admin.authHeader);

      expect(response.body.code).toBe("CLOSURE_BLOCKED");
      expect(response.body.details).toEqual({ reasons: ["OPEN_ORDERS"] });
      expect(sendEmailMock).not.toHaveBeenCalled();
      expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.ACTIVE);
    },
  );

  it("completes a closure once the order is delivered", async () => {
    const admin = await createAdminSession();
    const holder = await createSignedInUser(UserRole.BRAND_OWNER);
    await createOrder(holder.userId, "DELIVERED");
    const { body } = await requestClosure(holder);

    const response = await completeClosure(body.data.id, admin.authHeader);

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.CLOSURE_REQUESTED);
  });

  it("does not complete a closure within the return window of a delivery", async () => {
    const admin = await createAdminSession();
    const holder = await createSignedInUser(UserRole.BRAND_OWNER);
    await createDeliveredOrder(holder.userId, INSIDE_RETURN_WINDOW_DAYS);
    const { body } = await requestClosure(holder);

    const response = await completeClosure(body.data.id, admin.authHeader);

    expect(response.body.details).toEqual({ reasons: ["RECENT_DELIVERIES"] });
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.ACTIVE);
  });

  it("does not close a platform team account", async () => {
    const admin = await createAdminSession();
    const teammate = await createSignedInUser(UserRole.ADMIN);
    const { body } = await requestClosure(teammate);

    const response = await completeClosure(body.data.id, admin.authHeader);

    expect(response.body.code).toBe("CANNOT_CLOSE_ADMIN");
  });

  it("lets the platform cancel a pending request", async () => {
    const admin = await createAdminSession();
    const holder = await createSignedInUser(UserRole.BRAND_OWNER);
    const { body } = await requestClosure(holder);

    const response = await request(testApp)
      .post(`/api/platform/account-closure-requests/${body.data.id}/cancel`)
      .set("Authorization", admin.authHeader)
      .send({});

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(await findClosureRequest(body.data.id)).toMatchObject({
      status: AccountClosureStatus.CANCELLED,
      resolvedById: admin.userId,
    });
  });

  it("refuses to close the owner of a shop that is still open", async () => {
    const admin = await createAdminSession();
    const owner = await createSignedInUser(UserRole.BRAND_OWNER);
    const brand = await prisma.brand.create({
      data: {
        name: "Open Shop",
        contactName: "Owner",
        email: "open-shop@example.com",
        phone: "9800000000",
        instagram: "openshop",
      },
    });
    await prisma.brandMembership.create({
      data: { userId: owner.userId, brandId: brand.id, role: BrandRole.OWNER },
    });
    const { body } = await requestClosure(owner);

    const completion = await completeClosure(body.data.id, admin.authHeader);

    expect(completion.status).toBe(HTTP_STATUS.CONFLICT);
    expect(await findAccountStatus(owner.userId)).toBe(AccountStatus.ACTIVE);
  });
});
