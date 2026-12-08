import { randomUUID } from "node:crypto";

import { addDays } from "date-fns/addDays";
import { subDays } from "date-fns/subDays";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  AccountClosureStatus,
  AccountErasureStepName,
  AccountStatus,
  NotificationType,
  OAuthProvider,
} from "#generated/prisma/enums.js";
import { storage } from "#storage/storage.js";
import { DEFAULT_TEST_PASSWORD } from "#test/integration/auth-fixtures.js";
import { createSignedInUser } from "#test/integration/policy-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

import { queueFilesForDeletion } from "./account-erasure.files.js";
import { accountErasureWorker } from "./account-erasure.worker.js";
import { ERASURE_MAX_STEP_ATTEMPTS } from "./account-privacy.constants.js";

const { sendEmailMock } = vi.hoisted(() => ({ sendEmailMock: vi.fn() }));

vi.mock("#lib/email.utils.js", () => ({ sendEmail: sendEmailMock }));

const REOPEN_TOKEN_PATTERN = /reopen-account\?token=([\w.-]+)/;
const PAST_REOPEN_WINDOW_DAYS = 8;
const ONE_DAY = 1;
const HEIGHT_CM = 172;
const WEIGHT_KG = 64;

beforeEach(() => {
  vi.restoreAllMocks();
  sendEmailMock.mockReset();
  sendEmailMock.mockResolvedValue(true);
});

const closeAccount = (authHeader: string) =>
  request(testApp)
    .post("/api/account/closure-request")
    .set("Authorization", authHeader)
    .send({ password: DEFAULT_TEST_PASSWORD });

const endReopenWindow = (userId: string) =>
  prisma.accountClosureRequest.updateMany({
    where: { userId },
    data: {
      reopenableUntil: subDays(new Date(), 1),
      resolvedAt: subDays(new Date(), PAST_REOPEN_WINDOW_DAYS),
    },
  });

const createPersonalExtras = async (userId: string) => {
  await prisma.user.update({
    where: { id: userId },
    data: { heightCm: HEIGHT_CM, showHeight: true },
  });
  await prisma.savedAddress.create({
    data: { userId, fullName: "Sita Rai", phone: "9800000000", address: "Ward 4", city: "Pokhara" },
  });
  await prisma.userFitProfile.create({
    data: { userId, heightCm: HEIGHT_CM, weightKg: WEIGHT_KG },
  });
  await prisma.tastePreference.create({ data: { userId, categorySlugs: ["tops"] } });
  await prisma.pushSubscription.create({
    data: {
      userId,
      endpoint: `https://push.example/${randomUUID()}`,
      p256dhKey: "p",
      authKey: "a",
    },
  });
  await prisma.notification.create({
    data: { recipientId: userId, type: NotificationType.LOOK_LIKED },
  });
  await prisma.oAuthIdentity.create({
    data: {
      userId,
      provider: OAuthProvider.GOOGLE,
      providerUserId: randomUUID(),
      emailAtLinkTime: "sita@example.com",
    },
  });
};

const countPersonalExtras = async (userId: string) => {
  const counts = await Promise.all([
    prisma.savedAddress.count({ where: { userId } }),
    prisma.userFitProfile.count({ where: { userId } }),
    prisma.tastePreference.count({ where: { userId } }),
    prisma.pushSubscription.count({ where: { userId } }),
    prisma.notification.count({ where: { recipientId: userId } }),
    prisma.oAuthIdentity.count({ where: { userId } }),
    prisma.refreshToken.count({ where: { userId } }),
  ]);
  return counts.reduce((total, count) => total + count, 0);
};

const closeAndEndWindow = async () => {
  const account = await createSignedInUser();
  await createPersonalExtras(account.userId);
  const closed = await closeAccount(account.authHeader);
  expect(closed.status).toBe(HTTP_STATUS.CREATED);
  await endReopenWindow(account.userId);
  return account;
};

const findAccountStatus = async (userId: string) =>
  (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).accountStatus;

const findSteps = async (userId: string) => {
  const closure = await prisma.accountClosureRequest.findFirstOrThrow({ where: { userId } });
  return prisma.accountErasureStep.findMany({ where: { closureRequestId: closure.id } });
};

describe("erasing a closed account", () => {
  it("claims an account after its reopen window and removes its personal extras", async () => {
    const closed = await closeAndEndWindow();
    const bystander = await createSignedInUser();
    await createPersonalExtras(bystander.userId);

    await accountErasureWorker.runSweep();

    expect(await findAccountStatus(closed.userId)).toBe(AccountStatus.ERASURE_PENDING);
    expect(await countPersonalExtras(closed.userId)).toBe(0);
    const erasedUser = await prisma.user.findUniqueOrThrow({ where: { id: closed.userId } });
    expect(erasedUser.heightCm).toBeNull();
    expect(erasedUser.showHeight).toBe(false);
    const steps = await findSteps(closed.userId);
    expect(steps.map(({ step }) => step).sort()).toEqual(
      Object.values(AccountErasureStepName).sort(),
    );
    expect(steps.every(({ doneAt }) => doneAt !== null)).toBe(true);
    expect(await countPersonalExtras(bystander.userId)).toBeGreaterThan(0);
    expect(await findAccountStatus(bystander.userId)).toBe(AccountStatus.ACTIVE);
  });

  it("does nothing the second time round", async () => {
    const closed = await closeAndEndWindow();
    await accountErasureWorker.runSweep();
    const stepsBefore = await findSteps(closed.userId);

    await accountErasureWorker.runSweep();

    expect(await findSteps(closed.userId)).toEqual(stepsBefore);
  });

  it("leaves an account alone while its reopen window is still open", async () => {
    const account = await createSignedInUser();
    await createPersonalExtras(account.userId);
    await closeAccount(account.authHeader);

    await accountErasureWorker.runSweep();

    expect(await findAccountStatus(account.userId)).toBe(AccountStatus.CLOSURE_REQUESTED);
    expect(await countPersonalExtras(account.userId)).toBeGreaterThan(0);
  });

  it("never claims a closure that has no reopen deadline", async () => {
    const account = await closeAndEndWindow();
    await prisma.accountClosureRequest.updateMany({
      where: { userId: account.userId },
      data: { reopenableUntil: null },
    });

    await accountErasureWorker.runSweep();

    expect(await findAccountStatus(account.userId)).toBe(AccountStatus.CLOSURE_REQUESTED);
  });

  it("does not claim an account that was reopened first", async () => {
    const account = await createSignedInUser();
    await closeAccount(account.authHeader);
    const reopenToken = REOPEN_TOKEN_PATTERN.exec(sendEmailMock.mock.lastCall?.[0].body ?? "")?.[1];
    const reopened = await request(testApp)
      .post("/api/account/reopen")
      .send({ token: reopenToken });
    expect(reopened.status).toBe(HTTP_STATUS.OK);
    await endReopenWindow(account.userId);

    await accountErasureWorker.runSweep();

    expect(await findAccountStatus(account.userId)).toBe(AccountStatus.ACTIVE);
  });

  it("refuses to reopen an account once it has been claimed", async () => {
    const account = await createSignedInUser();
    await closeAccount(account.authHeader);
    const reopenToken = REOPEN_TOKEN_PATTERN.exec(sendEmailMock.mock.lastCall?.[0].body ?? "")?.[1];
    await endReopenWindow(account.userId);
    await accountErasureWorker.runSweep();

    const reopened = await request(testApp)
      .post("/api/account/reopen")
      .send({ token: reopenToken });

    expect(reopened.status).not.toBe(HTTP_STATUS.OK);
    expect(await findAccountStatus(account.userId)).toBe(AccountStatus.ERASURE_PENDING);
  });

  it("deletes queued files, treating one that is already gone as done", async () => {
    const closed = await closeAndEndWindow();
    const closure = await prisma.accountClosureRequest.findFirstOrThrow({
      where: { userId: closed.userId },
    });
    const deleteSpy = vi.spyOn(storage, "delete").mockResolvedValue(undefined);
    await queueFilesForDeletion(closure.id, ["posts/a.webp", "posts/b.webp"]);
    await queueFilesForDeletion(closure.id, ["posts/a.webp"]);

    await accountErasureWorker.runSweep();

    expect(deleteSpy).toHaveBeenCalledTimes(2);
    const queued = await prisma.fileDeletionQueueEntry.findMany({
      where: { closureRequestId: closure.id },
    });
    expect(queued).toHaveLength(2);
    expect(queued.every(({ doneAt }) => doneAt !== null)).toBe(true);
  });
});

describe("when an erasure step fails", () => {
  const queueUndeletableFile = async (userId: string) => {
    const closure = await prisma.accountClosureRequest.findFirstOrThrow({ where: { userId } });
    await queueFilesForDeletion(closure.id, ["posts/stuck.webp"]);
    return vi.spyOn(storage, "delete").mockRejectedValue(new Error("disk unavailable"));
  };

  const findFileDeletionStep = async (userId: string) =>
    (await findSteps(userId)).find(({ step }) => step === AccountErasureStepName.FILE_DELETION);

  it("records the failure, waits before retrying and keeps the earlier steps done", async () => {
    const closed = await closeAndEndWindow();
    const deleteSpy = await queueUndeletableFile(closed.userId);

    await accountErasureWorker.runSweep();
    const afterFirstTry = await findFileDeletionStep(closed.userId);
    await accountErasureWorker.runSweep();

    expect(afterFirstTry?.attempts).toBe(1);
    expect(afterFirstTry?.doneAt).toBeNull();
    expect(afterFirstTry?.nextAttemptAt).not.toBeNull();
    expect(deleteSpy).toHaveBeenCalledTimes(1);
    expect(await countPersonalExtras(closed.userId)).toBe(0);
    const cacheStep = (await findSteps(closed.userId)).find(
      ({ step }) => step === AccountErasureStepName.CACHE_REFRESH,
    );
    expect(cacheStep?.doneAt).toBeNull();
  });

  it("finishes the account once the retry succeeds", async () => {
    const closed = await closeAndEndWindow();
    await queueUndeletableFile(closed.userId);
    await accountErasureWorker.runSweep();
    vi.spyOn(storage, "delete").mockResolvedValue(undefined);

    await accountErasureWorker.runSweep(addDays(new Date(), ONE_DAY));

    expect((await findSteps(closed.userId)).every(({ doneAt }) => doneAt !== null)).toBe(true);
  });

  it("alerts operations once and stops retrying after the last attempt", async () => {
    const closed = await closeAndEndWindow();
    const deleteSpy = await queueUndeletableFile(closed.userId);

    for (let attempt = 0; attempt < ERASURE_MAX_STEP_ATTEMPTS + 2; attempt += 1) {
      await accountErasureWorker.runSweep(addDays(new Date(), ONE_DAY * (attempt + 1)));
    }

    const step = await findFileDeletionStep(closed.userId);
    expect(step?.attempts).toBe(ERASURE_MAX_STEP_ATTEMPTS);
    expect(step?.alertedAt).not.toBeNull();
    expect(deleteSpy).toHaveBeenCalledTimes(ERASURE_MAX_STEP_ATTEMPTS);
    const alerts = sendEmailMock.mock.calls.filter(([message]) =>
      String(message.subject).includes("erasure step keeps failing"),
    );
    expect(alerts).toHaveLength(1);
    expect(await findAccountStatus(closed.userId)).toBe(AccountStatus.ERASURE_PENDING);
  });
});

describe("closure status after erasure starts", () => {
  it("keeps the closure request completed", async () => {
    const closed = await closeAndEndWindow();

    await accountErasureWorker.runSweep();

    const closure = await prisma.accountClosureRequest.findFirstOrThrow({
      where: { userId: closed.userId },
    });
    expect(closure.status).toBe(AccountClosureStatus.COMPLETED);
    expect(closure.erasureClaimedAt).not.toBeNull();
  });
});
