import { randomUUID } from "node:crypto";

import { addDays } from "date-fns/addDays";
import { subDays } from "date-fns/subDays";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";

import { env } from "#config/env.config.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  AccountClosureSource,
  AccountClosureStatus,
  AccountErasureStatus,
  AccountErasureStepName,
  AccountStatus,
  BrandPayoutStatus,
  CommissionStatus,
  ContentReportReason,
  ContentReportStatus,
  ContentReportTarget,
  ExternalDeletionStatus,
  FulfilmentStatus,
  OrderRefundCause,
  OrderRefundMethod,
  OrderRefundStatus,
  PaymentMethod,
  PolicyAcceptanceSource,
  WithdrawOwnerType,
  WithdrawRequestStatus,
} from "#generated/prisma/enums.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { storage } from "#storage/storage.js";
import {
  createAdminSessionWithPlatformPermissions,
  createRoleLimitedStaffSession,
} from "#test/integration/auth-helpers.js";
import { createImageAsset, createLook } from "#test/integration/creator-look-fixtures.js";
import {
  closeAccountAndEndReopenWindow,
  createClosedAccountPastReopenWindow,
} from "#test/integration/erasure-fixtures.js";
import { createOrder, createPurchasableProduct } from "#test/integration/order-fixtures.js";
import { createSignedInUser, publishUserAgreements } from "#test/integration/policy-fixtures.js";
import { createTicketFixture } from "#test/integration/support-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import {
  createBrandWithMember,
  createOpenPolicy,
  createVerifiedBankAccount,
  grantAvailableBrandPayout,
  grantAvailableCommission,
} from "#test/integration/withdraw-fixtures.js";

import { queueFilesForDeletion } from "./account-erasure.files.js";
import { buildErasedEmail, buildErasedHandle } from "./account-erasure.identity.js";
import { accountErasureRepository, ERASURE_STEP_ORDER } from "./account-erasure.repository.js";
import { accountErasureWorker } from "./account-erasure.worker.js";
import { ERASED_ACCOUNT_NAME, ERASURE_MAX_STEP_ATTEMPTS } from "./account-privacy.constants.js";

vi.mock("#lib/email.utils.js", () => ({ sendEmail: vi.fn().mockResolvedValue(true) }));

const ONE_DAY = 1;
const AVATAR_ORIGINAL_KEY = "originals/avatar.jpg";
const AVATAR_THUMBNAIL_KEY = "thumbs/avatar.jpg";
const PERSON_PHONE = "9801234567";
const POSTHOG_TOKEN = "phc_test";
const POSTHOG_PROJECT_ID = "12345";
const POSTHOG_DELETE_KEY = "phx_delete_key";

let deleteSpy: MockInstance<typeof storage.delete>;

beforeEach(() => {
  vi.restoreAllMocks();
  deleteSpy = vi.spyOn(storage, "delete").mockResolvedValue(undefined);
});

afterEach(() => {
  env.POSTHOG_PROJECT_TOKEN = undefined;
  env.POSTHOG_PROJECT_ID = undefined;
  env.POSTHOG_PERSON_DELETE_API_KEY = undefined;
  vi.unstubAllGlobals();
});

const findUser = (userId: string) => prisma.user.findUniqueOrThrow({ where: { id: userId } });

const findClosure = (userId: string) =>
  prisma.accountClosureRequest.findFirstOrThrow({ where: { userId } });

const findStep = async (userId: string, step: AccountErasureStepName) => {
  const closure = await findClosure(userId);
  return prisma.accountErasureStep.findUniqueOrThrow({
    where: { closureRequestId_step: { closureRequestId: closure.id, step } },
  });
};

const createClosedAccountWithIdentity = async () => {
  const account = await createSignedInUser();
  const avatar = await createImageAsset(account.userId);
  await prisma.imageProcessingAsset.update({
    where: { id: avatar.id },
    data: { originalStorageKey: AVATAR_ORIGINAL_KEY, thumbnailStorageKey: AVATAR_THUMBNAIL_KEY },
  });
  await prisma.user.update({
    where: { id: account.userId },
    data: {
      name: "Sita Rai",
      phone: PERSON_PHONE,
      avatarImageAssetId: avatar.id,
      avatarUrl: "https://cdn.outfiqe.test/avatar.jpg",
    },
  });
  await closeAccountAndEndReopenWindow(account.userId, account.authHeader);
  return { ...account, avatarAssetId: avatar.id };
};

const reportTarget = (targetType: ContentReportTarget, targetId: string) =>
  prisma.contentReport.create({
    data: { targetType, targetId, reason: ContentReportReason.OTHER },
  });

const resolveReports = (targetId: string) =>
  prisma.contentReport.updateMany({
    where: { targetId },
    data: { status: ContentReportStatus.ACTIONED, resolvedAt: new Date() },
  });

const CLOSED_DAYS_AGO = 8;
const BRAND_PAYOUT_AMOUNT = 1_000;
const COMMISSION_AMOUNT = 300;
const REFUND_AMOUNT = 500;

const countFinancialRecords = async (userId: string) => {
  const [
    orders,
    orderItems,
    payments,
    refunds,
    commissions,
    withdrawRequests,
    bankAccounts,
    policyAcceptances,
    supportTickets,
  ] = await Promise.all([
    prisma.order.count({ where: { userId } }),
    prisma.orderItem.count({ where: { order: { userId } } }),
    prisma.paymentTransaction.count({ where: { order: { userId } } }),
    prisma.orderRefund.count({ where: { order: { userId } } }),
    prisma.creatorCommission.count({ where: { creatorId: userId } }),
    prisma.withdrawRequest.count({ where: { creatorId: userId } }),
    prisma.bankAccount.count({ where: { userId } }),
    prisma.policyAcceptance.count({ where: { userId } }),
    prisma.supportTicket.count({ where: { requesterUserId: userId } }),
  ]);
  return {
    orders,
    orderItems,
    payments,
    refunds,
    commissions,
    withdrawRequests,
    bankAccounts,
    policyAcceptances,
    supportTickets,
  };
};

const createFinancialRecords = async (userId: string) => {
  const { product, size } = await createPurchasableProduct(COMMISSION_AMOUNT);
  const order = await createOrder(userId, FulfilmentStatus.DELIVERED);
  await prisma.orderItem.create({
    data: {
      orderId: order.id,
      productId: product.id,
      sizeId: size.id,
      qty: 1,
      unitPrice: COMMISSION_AMOUNT,
      listUnitPrice: COMMISSION_AMOUNT,
    },
  });
  await prisma.paymentTransaction.create({
    data: { orderId: order.id, provider: PaymentMethod.COD, amount: order.total },
  });
  await prisma.orderRefund.create({
    data: {
      orderId: order.id,
      cause: OrderRefundCause.CUSTOMER_CANCELLED,
      reason: "Cancelled",
      status: OrderRefundStatus.SUCCEEDED,
      method: OrderRefundMethod.GATEWAY,
      settledAt: new Date(),
      goodsAmount: REFUND_AMOUNT,
      feeAmount: 0,
      totalAmount: REFUND_AMOUNT,
    },
  });
  const { id: commissionId } = await grantAvailableCommission(userId, COMMISSION_AMOUNT);
  await prisma.creatorCommission.update({
    where: { id: commissionId },
    data: { status: CommissionStatus.PAID, paidAt: new Date() },
  });
  const bankAccount = await createVerifiedBankAccount(userId);
  const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR);
  await prisma.withdrawRequest.create({
    data: {
      ownerType: WithdrawOwnerType.CREATOR,
      creatorId: userId,
      requestedById: userId,
      bankAccountId: bankAccount.id,
      policyId: policy.id,
      amount: COMMISSION_AMOUNT,
      status: WithdrawRequestStatus.PAID,
      paidAt: new Date(),
    },
  });
  const [termsVersionId] = await publishUserAgreements();
  if (!termsVersionId) throw new Error("No agreement version was published");
  await prisma.policyAcceptance.create({
    data: {
      policyVersionId: termsVersionId,
      userId,
      source: PolicyAcceptanceSource.SETTINGS,
    },
  });
  await createTicketFixture({ requesterUserId: userId });

  return { order, expectedCounts: await countFinancialRecords(userId) };
};

describe("replacing the identity of an erased account", () => {
  it("stores the original details in the restricted record and replaces them on the account", async () => {
    const closed = await createClosedAccountWithIdentity();

    await accountErasureWorker.runSweep();

    const user = await findUser(closed.userId);
    expect(user).toMatchObject({
      name: ERASED_ACCOUNT_NAME,
      email: buildErasedEmail(closed.userId),
      handle: buildErasedHandle(closed.userId),
      phone: null,
      passwordHash: null,
      avatarUrl: null,
      avatarImageAssetId: null,
      accountStatus: AccountStatus.ERASED,
    });
    const record = await prisma.closedAccountIdentity.findUniqueOrThrow({
      where: { userId: closed.userId },
    });
    expect(record).toMatchObject({
      name: "Sita Rai",
      email: closed.email,
      phone: PERSON_PHONE,
      purgeAfter: null,
    });
  });

  it("removes the profile photo and its stored files", async () => {
    const closed = await createClosedAccountWithIdentity();

    await accountErasureWorker.runSweep();

    expect(
      await prisma.imageProcessingAsset.findUnique({ where: { id: closed.avatarAssetId } }),
    ).toBeNull();
    expect(deleteSpy).toHaveBeenCalledWith(AVATAR_ORIGINAL_KEY);
    expect(deleteSpy).toHaveBeenCalledWith(AVATAR_THUMBNAIL_KEY);
  });

  it("stops the old email from signing in", async () => {
    const closed = await createClosedAccountWithIdentity();

    await accountErasureWorker.runSweep();

    const attempt = await request(testApp)
      .post("/api/auth/login")
      .send({ email: closed.email, password: "anything-at-all" });
    expect(attempt.status).not.toBe(HTTP_STATUS.OK);
    expect(JSON.stringify(attempt.body)).not.toContain("Sita Rai");
  });

  it("keeps the first identity record when the step runs again", async () => {
    const closed = await createClosedAccountWithIdentity();
    await accountErasureWorker.runSweep();
    const closure = await findClosure(closed.userId);
    await prisma.accountErasureStep.updateMany({
      where: { closureRequestId: closure.id, step: AccountErasureStepName.IDENTITY_RECORD },
      data: { doneAt: null },
    });
    await prisma.user.update({
      where: { id: closed.userId },
      data: { accountStatus: AccountStatus.ERASURE_PENDING },
    });

    await accountErasureWorker.runSweep();

    const records = await prisma.closedAccountIdentity.findMany({
      where: { userId: closed.userId },
    });
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ name: "Sita Rai", email: closed.email });
  });

  it("refuses to carry on when the account was replaced before its record was stored", async () => {
    const closed = await createClosedAccountWithIdentity();
    await prisma.user.update({
      where: { id: closed.userId },
      data: { email: buildErasedEmail(closed.userId) },
    });

    await accountErasureWorker.runSweep();

    const step = await findStep(closed.userId, AccountErasureStepName.IDENTITY_RECORD);
    expect(step.doneAt).toBeNull();
    expect(step.attempts).toBe(1);
    expect(await prisma.closedAccountIdentity.count({ where: { userId: closed.userId } })).toBe(0);
    expect((await findUser(closed.userId)).accountStatus).toBe(AccountStatus.ERASURE_PENDING);
  });
});

describe("reading the restricted identity record", () => {
  it("is refused without the identity permission", async () => {
    const closed = await createClosedAccountWithIdentity();
    await accountErasureWorker.runSweep();
    const staff = await createRoleLimitedStaffSession("platform:compliance:manage");

    const response = await request(testApp)
      .get(`/api/platform/closed-account-identities/${closed.userId}`)
      .set("Authorization", staff.authHeader);

    expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
  });

  it("returns the details and writes an audit entry for every view", async () => {
    const closed = await createClosedAccountWithIdentity();
    await accountErasureWorker.runSweep();
    const admin = await createAdminSessionWithPlatformPermissions("platform:identity-records:read");

    const response = await request(testApp)
      .get(`/api/platform/closed-account-identities/${closed.userId}`)
      .set("Authorization", admin.authHeader);

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data).toMatchObject({ name: "Sita Rai", email: closed.email });
    const entries = await prisma.platformAuditLog.findMany({
      where: {
        action: PLATFORM_AUDIT_ACTION.IDENTITY_RECORD_VIEWED,
        actorUserId: admin.userId,
        targetId: closed.userId,
      },
    });
    expect(entries).toHaveLength(1);
    expect(JSON.stringify(entries[0])).not.toContain(closed.email);
  });

  it("answers not found for an account without a record", async () => {
    const admin = await createAdminSessionWithPlatformPermissions("platform:identity-records:read");

    const response = await request(testApp)
      .get(`/api/platform/closed-account-identities/${randomUUID()}`)
      .set("Authorization", admin.authHeader);

    expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
  });
});

describe("asking outside services to delete", () => {
  const enablePosthog = () => {
    env.POSTHOG_PROJECT_TOKEN = POSTHOG_TOKEN;
    env.POSTHOG_PROJECT_ID = POSTHOG_PROJECT_ID;
    env.POSTHOG_PERSON_DELETE_API_KEY = POSTHOG_DELETE_KEY;
  };

  const findPosthogRequest = async (userId: string) => {
    const closure = await findClosure(userId);
    return prisma.externalDeletionRequest.findFirstOrThrow({
      where: { closureRequestId: closure.id },
    });
  };

  it("treats a service that is not in use as nothing to delete", async () => {
    const closed = await createClosedAccountPastReopenWindow();

    await accountErasureWorker.runSweep();

    const posthog = await findPosthogRequest(closed.userId);
    expect(posthog.status).toBe(ExternalDeletionStatus.NOT_APPLICABLE);
    expect((await findUser(closed.userId)).accountStatus).toBe(AccountStatus.ERASED);
  });

  it("asks PostHog to delete the person profile but keeps their events", async () => {
    enablePosthog();
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: HTTP_STATUS.OK }));
    vi.stubGlobal("fetch", fetchMock);
    const closed = await createClosedAccountPastReopenWindow();

    await accountErasureWorker.runSweep();

    const [url, init] = fetchMock.mock.calls.at(0) ?? [];
    expect(String(url)).toContain(`/api/projects/${POSTHOG_PROJECT_ID}/persons/bulk_delete/`);
    expect(init.headers.Authorization).toBe(`Bearer ${POSTHOG_DELETE_KEY}`);
    expect(JSON.parse(init.body)).toEqual({ distinct_ids: [closed.userId], delete_events: false });
    expect((await findPosthogRequest(closed.userId)).status).toBe(ExternalDeletionStatus.DONE);
  });

  it("keeps the erasure open and retries when the service is down", async () => {
    enablePosthog();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: HTTP_STATUS.SERVICE_UNAVAILABLE })),
    );
    const closed = await createClosedAccountPastReopenWindow();

    await accountErasureWorker.runSweep();

    const posthog = await findPosthogRequest(closed.userId);
    expect(posthog).toMatchObject({ status: ExternalDeletionStatus.PENDING, attempts: 1 });
    expect(posthog.lastError).not.toContain(closed.userId);
    expect((await findUser(closed.userId)).accountStatus).toBe(AccountStatus.ERASURE_PENDING);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: HTTP_STATUS.OK })),
    );
    await accountErasureWorker.runSweep(addDays(new Date(), ONE_DAY));

    expect((await findPosthogRequest(closed.userId)).status).toBe(ExternalDeletionStatus.DONE);
    expect((await findUser(closed.userId)).accountStatus).toBe(AccountStatus.ERASED);
  });

  it("does not skip PostHog silently when events are collected but no deletion key is set", async () => {
    env.POSTHOG_PROJECT_TOKEN = POSTHOG_TOKEN;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const closed = await createClosedAccountPastReopenWindow();

    await accountErasureWorker.runSweep();

    expect(fetchMock).not.toHaveBeenCalled();
    expect((await findPosthogRequest(closed.userId)).status).toBe(ExternalDeletionStatus.PENDING);
    expect((await findUser(closed.userId)).accountStatus).toBe(AccountStatus.ERASURE_PENDING);
  });
});

describe("the progress view while an erasure waits", () => {
  it("shows the open reports and active holds that keep the erasure paused", async () => {
    const closed = await createClosedAccountPastReopenWindow();
    const look = await createLook(closed.userId, "Reported look");
    const closure = await findClosure(closed.userId);
    await prisma.$transaction((tx) =>
      accountErasureRepository.claim(
        { requestId: closure.id, userId: closed.userId, now: new Date() },
        tx,
      ),
    );
    await reportTarget(ContentReportTarget.CREATOR_LOOK, look.id);
    await accountErasureWorker.runSweep();
    const admin = await createAdminSessionWithPlatformPermissions("platform:compliance:read");

    const progress = await request(testApp)
      .get(`/api/platform/account-closure-requests/${closure.id}/erasure`)
      .set("Authorization", admin.authHeader);

    expect(progress.status).toBe(HTTP_STATUS.OK);
    expect(progress.body.data.erasureStatus).toBe(AccountErasureStatus.PAUSED);
    expect(progress.body.data.hold).toEqual({ openReportCount: 1, activeHoldCount: 0 });

    await resolveReports(look.id);
    await accountErasureWorker.runSweep();

    expect((await findUser(closed.userId)).accountStatus).toBe(AccountStatus.ERASED);
  });

  it("does not finish while a report that appeared after the claim is open", async () => {
    const closed = await createClosedAccountPastReopenWindow();
    const closure = await findClosure(closed.userId);
    await prisma.$transaction((tx) =>
      accountErasureRepository.claim(
        { requestId: closure.id, userId: closed.userId, now: new Date() },
        tx,
      ),
    );
    const look = await createLook(closed.userId, "Late report");
    await reportTarget(ContentReportTarget.CREATOR_LOOK, look.id);

    await accountErasureWorker.runSweep();

    expect((await findStep(closed.userId, AccountErasureStepName.FINALIZE)).doneAt).toBeNull();
    expect((await findClosure(closed.userId)).erasureStatus).toBe(AccountErasureStatus.PAUSED);
  });
});

describe("an erasure waits for the account's unsettled business", () => {
  it("is not claimed while an order is open, and is claimed once it is delivered", async () => {
    const closed = await createClosedAccountPastReopenWindow();
    const order = await createOrder(closed.userId, FulfilmentStatus.PLACED);

    await accountErasureWorker.runSweep();

    expect((await findClosure(closed.userId)).erasureClaimedAt).toBeNull();
    expect((await findUser(closed.userId)).accountStatus).toBe(AccountStatus.CLOSURE_REQUESTED);

    await prisma.order.update({
      where: { id: order.id },
      data: { fulfilmentStatus: FulfilmentStatus.DELIVERED },
    });
    await accountErasureWorker.runSweep();

    expect((await findClosure(closed.userId)).erasureClaimedAt).not.toBeNull();
    expect((await findUser(closed.userId)).accountStatus).not.toBe(AccountStatus.CLOSURE_REQUESTED);
  });

  it("is claimed even while the account still has commission the sweep will void", async () => {
    const closed = await createClosedAccountPastReopenWindow();
    await grantAvailableCommission(closed.userId, COMMISSION_AMOUNT);

    await accountErasureWorker.runSweep();

    expect((await findClosure(closed.userId)).erasureClaimedAt).not.toBeNull();
  });
});

describe("every erasure step waits while the account is held", () => {
  const HELD_STEPS = [
    AccountErasureStepName.PERSONAL_EXTRAS,
    AccountErasureStepName.CONTENT_REVIEWS,
    AccountErasureStepName.FILE_DELETION,
    AccountErasureStepName.EXTERNAL_DELETION,
    AccountErasureStepName.FINALIZE,
  ];

  it.each(HELD_STEPS)("holds %s when a report is open", async (heldStep) => {
    env.POSTHOG_PROJECT_TOKEN = POSTHOG_TOKEN;
    env.POSTHOG_PROJECT_ID = POSTHOG_PROJECT_ID;
    env.POSTHOG_PERSON_DELETE_API_KEY = POSTHOG_DELETE_KEY;
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: HTTP_STATUS.OK }));
    vi.stubGlobal("fetch", fetchMock);
    const closed = await createClosedAccountPastReopenWindow();
    const closure = await findClosure(closed.userId);
    await prisma.$transaction((tx) =>
      accountErasureRepository.claim(
        { requestId: closure.id, userId: closed.userId, now: new Date() },
        tx,
      ),
    );
    await prisma.savedAddress.create({
      data: {
        userId: closed.userId,
        fullName: "Sita Rai",
        phone: PERSON_PHONE,
        address: "Ward 4",
        city: "Pokhara",
      },
    });
    await queueFilesForDeletion(closure.id, ["posts/held.webp"]);
    await prisma.accountErasureStep.updateMany({
      where: {
        closureRequestId: closure.id,
        step: { in: ERASURE_STEP_ORDER.slice(0, ERASURE_STEP_ORDER.indexOf(heldStep)) },
      },
      data: { doneAt: new Date() },
    });
    const look = await createLook(closed.userId, "Reported look");
    await reportTarget(ContentReportTarget.CREATOR_LOOK, look.id);

    await accountErasureWorker.runSweep();

    expect((await findStep(closed.userId, heldStep)).doneAt).toBeNull();
    expect((await findClosure(closed.userId)).erasureStatus).toBe(AccountErasureStatus.PAUSED);
    expect(deleteSpy).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await prisma.savedAddress.count({ where: { userId: closed.userId } })).toBe(1);
  });
});

describe("finishing an erasure", () => {
  it("keeps orders, payments and every other sales, tax and financial record unchanged", async () => {
    const closed = await createClosedAccountPastReopenWindow();
    const records = await createFinancialRecords(closed.userId);

    await accountErasureWorker.runSweep();

    expect(await countFinancialRecords(closed.userId)).toEqual(records.expectedCounts);
    const keptOrder = await prisma.order.findUniqueOrThrow({ where: { id: records.order.id } });
    expect(keptOrder).toMatchObject({
      userId: closed.userId,
      total: records.order.total,
      fullName: records.order.fullName,
      phone: records.order.phone,
      address: records.order.address,
      city: records.order.city,
    });
    expect((await findUser(closed.userId)).accountStatus).toBe(AccountStatus.ERASED);
  });

  it("keeps a brand owner's brand payouts and the brand's orders", async () => {
    const { brand, member } = await createBrandWithMember();
    await prisma.user.update({
      where: { id: member.id },
      data: { accountStatus: AccountStatus.CLOSURE_REQUESTED },
    });
    await prisma.accountClosureRequest.create({
      data: {
        userId: member.id,
        source: AccountClosureSource.SELF_SERVICE,
        confirmationCode: `code-${member.id}`,
        status: AccountClosureStatus.COMPLETED,
        resolvedAt: subDays(new Date(), CLOSED_DAYS_AGO),
        reopenableUntil: subDays(new Date(), ONE_DAY),
      },
    });
    await grantAvailableBrandPayout(brand.id, BRAND_PAYOUT_AMOUNT);
    await prisma.brandPayout.updateMany({
      where: { brandId: brand.id },
      data: { status: BrandPayoutStatus.WITHDRAWN, withdrawnAt: new Date() },
    });
    const payoutsBefore = await prisma.brandPayout.findMany({ where: { brandId: brand.id } });

    await accountErasureWorker.runSweep();

    const payoutsAfter = await prisma.brandPayout.findMany({ where: { brandId: brand.id } });
    expect(payoutsBefore).toHaveLength(1);
    expect(payoutsAfter).toEqual(payoutsBefore);
    expect(await prisma.brand.count({ where: { id: brand.id } })).toBe(1);
    expect((await findUser(member.id)).accountStatus).toBe(AccountStatus.ERASED);
  });

  it("marks every step done and the request completed", async () => {
    const closed = await createClosedAccountPastReopenWindow();

    await accountErasureWorker.runSweep();

    const closure = await findClosure(closed.userId);
    const steps = await prisma.accountErasureStep.findMany({
      where: { closureRequestId: closure.id },
    });
    expect(steps).toHaveLength(Object.values(AccountErasureStepName).length);
    expect(steps.every(({ doneAt }) => doneAt !== null)).toBe(true);
    expect(closure.erasureStatus).toBe(AccountErasureStatus.COMPLETED);
  });

  it("does not finish while a queued file is still waiting", async () => {
    const closed = await createClosedAccountPastReopenWindow();
    const closure = await findClosure(closed.userId);
    await queueFilesForDeletion(closure.id, ["posts/stuck.webp"]);
    deleteSpy.mockRejectedValue(new Error("disk unavailable"));

    await accountErasureWorker.runSweep();

    expect((await findUser(closed.userId)).accountStatus).toBe(AccountStatus.ERASURE_PENDING);
    expect((await findClosure(closed.userId)).erasureStatus).toBe(AccountErasureStatus.IN_PROGRESS);
  });

  it("survives two sweeps running at once", async () => {
    const closed = await createClosedAccountWithIdentity();

    await Promise.all([accountErasureWorker.runSweep(), accountErasureWorker.runSweep()]);

    expect((await findUser(closed.userId)).accountStatus).toBe(AccountStatus.ERASED);
    expect(await prisma.closedAccountIdentity.count({ where: { userId: closed.userId } })).toBe(1);
    expect(
      await prisma.accountErasureStep.count({
        where: { closureRequestId: (await findClosure(closed.userId)).id },
      }),
    ).toBe(Object.values(AccountErasureStepName).length);
  });
});

describe("retrying a stuck erasure", () => {
  const stickFileDeletion = async (userId: string) => {
    const closure = await findClosure(userId);
    await queueFilesForDeletion(closure.id, ["posts/stuck.webp"]);
    deleteSpy.mockRejectedValue(new Error("disk unavailable"));
    for (let attempt = 0; attempt < ERASURE_MAX_STEP_ATTEMPTS; attempt += 1) {
      await accountErasureWorker.runSweep(addDays(new Date(), ONE_DAY * (attempt + 1)));
    }
    return closure.id;
  };

  it("marks the request failed once a step runs out of attempts", async () => {
    const closed = await createClosedAccountPastReopenWindow();

    await stickFileDeletion(closed.userId);

    expect((await findClosure(closed.userId)).erasureStatus).toBe(AccountErasureStatus.FAILED);
  });

  it("lets compliance staff retry it and shows the progress", async () => {
    const closed = await createClosedAccountPastReopenWindow();
    const closureId = await stickFileDeletion(closed.userId);
    const admin = await createAdminSessionWithPlatformPermissions("platform:compliance:manage");

    const retried = await request(testApp)
      .post(`/api/platform/account-closure-requests/${closureId}/erasure/retry`)
      .set("Authorization", admin.authHeader);

    expect(retried.status).toBe(HTTP_STATUS.OK);
    expect(retried.body.data.retriedStepCount).toBe(1);
    deleteSpy.mockResolvedValue(undefined);
    await accountErasureWorker.runSweep(addDays(new Date(), ONE_DAY * 10));
    const progress = await request(testApp)
      .get(`/api/platform/account-closure-requests/${closureId}/erasure`)
      .set("Authorization", admin.authHeader);
    expect(progress.status).toBe(HTTP_STATUS.OK);
    expect(progress.body.data.erasureStatus).toBe(AccountErasureStatus.COMPLETED);
    expect(JSON.stringify(progress.body)).not.toContain(closed.email);
  });

  it("does nothing for a request that is not stuck", async () => {
    const closed = await createClosedAccountPastReopenWindow();
    await accountErasureWorker.runSweep();
    const closure = await findClosure(closed.userId);
    const admin = await createAdminSessionWithPlatformPermissions("platform:compliance:manage");

    const retried = await request(testApp)
      .post(`/api/platform/account-closure-requests/${closure.id}/erasure/retry`)
      .set("Authorization", admin.authHeader);

    expect(retried.body.data.retriedStepCount).toBe(0);
  });

  it("answers not found before erasure has started", async () => {
    const account = await createSignedInUser();
    await closeAccountAndEndReopenWindow(account.userId, account.authHeader);
    const closure = await findClosure(account.userId);
    const admin = await createAdminSessionWithPlatformPermissions("platform:compliance:read");

    const progress = await request(testApp)
      .get(`/api/platform/account-closure-requests/${closure.id}/erasure`)
      .set("Authorization", admin.authHeader);

    expect(progress.status).toBe(HTTP_STATUS.NOT_FOUND);
  });
});

describe("accounts that are suspended or banned", () => {
  it.each([AccountStatus.SUSPENDED, AccountStatus.BANNED])(
    "never claims or anonymises a %s account that has a finished closure request",
    async (accountStatus) => {
      const account = await createSignedInUser();
      await closeAccountAndEndReopenWindow(account.userId, account.authHeader);
      await prisma.user.update({ where: { id: account.userId }, data: { accountStatus } });

      await accountErasureWorker.runSweep();

      const user = await findUser(account.userId);
      expect(user.accountStatus).toBe(accountStatus);
      expect(user.email).toBe(account.email);
      expect((await findClosure(account.userId)).erasureClaimedAt).toBeNull();
      expect(await prisma.closedAccountIdentity.count({ where: { userId: account.userId } })).toBe(
        0,
      );
    },
  );
});
