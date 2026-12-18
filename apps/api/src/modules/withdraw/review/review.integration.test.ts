import { randomUUID } from "node:crypto";

import { subDays } from "date-fns/subDays";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  BankAccountVerificationMethod,
  BankQrCheckStatus,
  BankType,
  BrandPayoutStatus,
  BrandRole,
  CommissionScope,
  CommissionSource,
  CommissionStatus,
  LedgerEntryKind,
  OutfitOfferPayoutStatus,
  OutfitOfferStatus,
  OutfitStatus,
  PaymentMethod,
  ProductStatus,
  UserRole,
  WithdrawOwnerType,
  WithdrawRequestStatus,
  WithdrawWindowType,
} from "#generated/prisma/enums.js";
import { commissionRepository } from "#modules/commissions/commission.repository.js";
import { redis } from "#redis/redis.client.js";
import { createRoleLimitedStaffSession } from "#test/integration/auth-helpers.js";
import {
  createAdminSession,
  createAdminSessionWithPlatformPermissions,
} from "#test/integration/auth-helpers.js";
import { UNRELATED_PLATFORM_PERMISSION_KEY } from "#test/integration/crm-fixtures.js";
import { ensureProductType } from "#test/integration/product-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";

import { getAvailableLedgerBalance } from "../withdraw.balance.js";
import { withdrawRepository } from "../withdraw.repository.js";

beforeEach(async () => {
  await redis.flushdb();
});

const createUser = async (role: UserRole = UserRole.CUSTOMER) => {
  const suffix = randomUUID().slice(0, 8);
  return prisma.user.create({
    data: {
      email: `withdraw-admin-tester-${suffix}@outfiqe.test`,
      name: "Withdraw Admin Tester",
      handle: `withdraw-admin-tester-${suffix}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      role,
    },
  });
};

const createOpenPolicy = async (
  ownerType: WithdrawOwnerType,
  overrides: Partial<Record<string, unknown>> = {},
) => {
  await prisma.withdrawPolicy.updateMany({
    where: { ownerType, isActive: true },
    data: { isActive: false },
  });
  const admin = await createUser(UserRole.ADMIN);
  return prisma.withdrawPolicy.create({
    data: {
      ownerType,
      minAmount: 500,
      maxAmount: 100_000,
      windowType: WithdrawWindowType.CUSTOM_DAYS,
      windowValue: 1,
      maxAttemptsPerWindow: 5,
      cooldownAfterRejectionDays: 7,
      processingNoteText: "Processed manually.",
      isActive: true,
      updatedById: admin.id,
      ...overrides,
    },
  });
};

const createBank = () =>
  prisma.nepalBank.create({
    data: {
      name: `Bank ${randomUUID().slice(0, 6)}`,
      code: randomUUID().slice(0, 8).toUpperCase(),
      type: BankType.COMMERCIAL,
      isActive: true,
    },
  });

const createVerifiedBankAccount = async (userId: string) => {
  const bank = await createBank();
  return prisma.bankAccount.create({
    data: {
      userId,
      bankId: bank.id,
      accountName: "Account Holder",
      accountNumberCiphertext: "fake.fake.fake",
      accountNumberLast4: "1234",
      branchName: "Branch",
      qrCodeImageUrl: "https://cdn.outfiqe.test/bank-qr.png",
      isDefault: true,
      isVerified: true,
    },
  });
};

const grantAvailableCommission = async (creatorId: string, amount: number) => {
  const tier = await prisma.commissionTier.create({
    data: { minPrice: 0, maxPrice: null, amount, sortOrder: 0 },
  });
  const buyer = await createUser(UserRole.CUSTOMER);
  const brand = await prisma.brand.create({
    data: {
      name: `Commission Brand ${randomUUID().slice(0, 6)}`,
      contactName: "Contact",
      email: `${randomUUID()}@brand.outfiqe.test`,
      phone: uniquePhone(),
      instagram: `@${randomUUID().slice(0, 8)}`,
    },
  });
  const product = await prisma.product.create({
    data: {
      brandId: brand.id,
      name: "Item",
      price: amount,
      productTypeId: await ensureProductType(),
      status: ProductStatus.APPROVED,
    },
  });
  const size = await prisma.productSize.create({
    data: { productId: product.id, label: "M", stock: 5 },
  });
  const order = await prisma.order.create({
    data: {
      userId: buyer.id,
      fullName: "Buyer",
      phone: uniquePhone(),
      address: "Somewhere",
      city: "Kathmandu",
      paymentMethod: PaymentMethod.COD,
      subtotal: amount,
      deliveryFee: 0,
      total: amount,
      items: {
        create: [
          {
            productId: product.id,
            sizeId: size.id,
            qty: 1,
            unitPrice: amount,
            listUnitPrice: amount,
          },
        ],
      },
    },
    include: { items: true },
  });
  const orderItemId = order.items[0]?.id;
  if (!orderItemId) throw new Error("order item not created");

  return prisma.creatorCommission.create({
    data: {
      creatorId,
      orderItemId,
      source: CommissionSource.TAG_CLICK,
      tierId: tier.id,
      amount,
      status: CommissionStatus.AVAILABLE,
    },
  });
};

const DAYS_SINCE_OFFER_RELEASED = 1;

const grantReleasedOfferPayout = async (creatorId: string, amount: number) => {
  const brand = await prisma.brand.create({
    data: {
      name: `Offer Brand ${randomUUID().slice(0, 6)}`,
      contactName: "Contact",
      email: `${randomUUID()}@brand.outfiqe.test`,
      phone: uniquePhone(),
      instagram: `@${randomUUID().slice(0, 8)}`,
    },
  });
  const outfit = await prisma.outfit.create({
    data: {
      title: "Offered build",
      status: OutfitStatus.LOCKED,
      version: 1,
      createdById: creatorId,
    },
  });
  const releasedAt = subDays(new Date(), DAYS_SINCE_OFFER_RELEASED);
  return prisma.outfitOffer.create({
    data: {
      outfitId: outfit.id,
      outfitVersion: 1,
      brandId: brand.id,
      creatorId,
      amount,
      paymentMethod: PaymentMethod.KHALTI,
      status: OutfitOfferStatus.RELEASED,
      payoutStatus: OutfitOfferPayoutStatus.AVAILABLE,
      releasedAt,
      createdAt: releasedAt,
    },
  });
};

const createWithdrawRequest = async (
  creator: { id: string },
  bankAccountId: string,
  policyId: string,
  amount: number,
  overrides: Partial<Record<string, unknown>> = {},
) =>
  prisma.withdrawRequest.create({
    data: {
      ownerType: WithdrawOwnerType.CREATOR,
      creatorId: creator.id,
      requestedById: creator.id,
      bankAccountId,
      policyId,
      amount,
      status: WithdrawRequestStatus.PENDING,
      ...overrides,
    },
  });

describe("PATCH /api/withdraw/admin/requests/:id/approve", () => {
  it("requires an identity cross-check on a bank account's first payout", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:withdraw:manage",
    );
    const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR);
    const creator = await createUser();
    const bankAccount = await createVerifiedBankAccount(creator.id);
    const withdrawRequest = await createWithdrawRequest(creator, bankAccount.id, policy.id, 1000);

    const withoutConfirmation = await request(testApp)
      .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/approve`)
      .set("Authorization", authHeader)
      .send({});
    expect(withoutConfirmation.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(withoutConfirmation.body.code).toBe("IDENTITY_CROSS_CHECK_REQUIRED");

    const withConfirmation = await request(testApp)
      .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/approve`)
      .set("Authorization", authHeader)
      .send({ identityCrossCheckConfirmed: true });
    expect(withConfirmation.status).toBe(HTTP_STATUS.OK);

    const updatedRequest = await prisma.withdrawRequest.findUniqueOrThrow({
      where: { id: withdrawRequest.id },
    });
    expect(updatedRequest.status).toBe(WithdrawRequestStatus.APPROVED);

    const updatedAccount = await prisma.bankAccount.findUniqueOrThrow({
      where: { id: bankAccount.id },
    });
    expect(updatedAccount.firstPayoutCrossCheckedAt).not.toBeNull();
  });

  it("still requires the cross-check on the first payout to an account verified by its QR", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:withdraw:manage",
    );
    const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR);
    const creator = await createUser();
    const bankAccount = await createVerifiedBankAccount(creator.id);
    await prisma.bankAccount.update({
      where: { id: bankAccount.id },
      data: {
        verificationMethod: BankAccountVerificationMethod.QR_MATCH,
        qrCheckStatus: BankQrCheckStatus.MATCHED,
      },
    });
    const withdrawRequest = await createWithdrawRequest(creator, bankAccount.id, policy.id, 1000);

    const withoutConfirmation = await request(testApp)
      .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/approve`)
      .set("Authorization", authHeader)
      .send({});

    expect(withoutConfirmation.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(withoutConfirmation.body.code).toBe("IDENTITY_CROSS_CHECK_REQUIRED");
  });

  it("blocks a platform staffer without platform:withdraw:manage", async () => {
    const { authHeader } = await createRoleLimitedStaffSession(UNRELATED_PLATFORM_PERMISSION_KEY);
    const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR);
    const creator = await createUser();
    const bankAccount = await createVerifiedBankAccount(creator.id);
    const withdrawRequest = await createWithdrawRequest(creator, bankAccount.id, policy.id, 1000);

    const response = await request(testApp)
      .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/approve`)
      .set("Authorization", authHeader)
      .send({ identityCrossCheckConfirmed: true });

    expect(response.status).toBe(403);
    const untouchedRequest = await prisma.withdrawRequest.findUniqueOrThrow({
      where: { id: withdrawRequest.id },
    });
    expect(untouchedRequest.status).toBe(WithdrawRequestStatus.PENDING);
  });

  it("requires an identity cross-check on a brand bank account's first payout", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:withdraw:manage",
    );
    const policy = await createOpenPolicy(WithdrawOwnerType.BUSINESS);
    const brand = await prisma.brand.create({
      data: {
        name: `Cross-Check Brand ${randomUUID().slice(0, 6)}`,
        contactName: "Contact",
        email: `${randomUUID()}@brand.outfiqe.test`,
        phone: uniquePhone(),
        instagram: `@${randomUUID().slice(0, 8)}`,
      },
    });
    const member = await createUser(UserRole.BRAND_OWNER);
    await prisma.brandMembership.create({
      data: { userId: member.id, brandId: brand.id, role: BrandRole.OWNER },
    });
    const bank = await createBank();
    const brandBankAccount = await prisma.brandBankAccount.create({
      data: {
        brandId: brand.id,
        bankId: bank.id,
        accountName: "Brand Account",
        accountNumberCiphertext: "fake.fake.fake",
        accountNumberLast4: "5678",
        branchName: "Branch",
        isDefault: true,
        isVerified: true,
      },
    });
    const withdrawRequest = await prisma.withdrawRequest.create({
      data: {
        ownerType: WithdrawOwnerType.BUSINESS,
        brandId: brand.id,
        requestedById: member.id,
        brandBankAccountId: brandBankAccount.id,
        policyId: policy.id,
        amount: 1000,
      },
    });

    const withoutConfirmation = await request(testApp)
      .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/approve`)
      .set("Authorization", authHeader)
      .send({});
    expect(withoutConfirmation.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(withoutConfirmation.body.code).toBe("IDENTITY_CROSS_CHECK_REQUIRED");

    const withConfirmation = await request(testApp)
      .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/approve`)
      .set("Authorization", authHeader)
      .send({ identityCrossCheckConfirmed: true });
    expect(withConfirmation.status).toBe(HTTP_STATUS.OK);

    const updatedAccount = await prisma.brandBankAccount.findUniqueOrThrow({
      where: { id: brandBankAccount.id },
    });
    expect(updatedAccount.firstPayoutCrossCheckedAt).not.toBeNull();
  });

  it("does not re-require the cross-check on a second payout to the same account", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:withdraw:manage",
    );
    const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR);
    const creator = await createUser();
    const bankAccount = await createVerifiedBankAccount(creator.id);

    const first = await createWithdrawRequest(creator, bankAccount.id, policy.id, 1000);
    await request(testApp)
      .patch(`/api/withdraw/admin/requests/${first.id}/approve`)
      .set("Authorization", authHeader)
      .send({ identityCrossCheckConfirmed: true });

    const second = await createWithdrawRequest(creator, bankAccount.id, policy.id, 500);
    const response = await request(testApp)
      .patch(`/api/withdraw/admin/requests/${second.id}/approve`)
      .set("Authorization", authHeader)
      .send({});

    expect(response.status).toBe(HTTP_STATUS.OK);
  });

  it("requires a second, different admin for a soft-ceiling request", async () => {
    const admin1 = await createAdminSessionWithPlatformPermissions("platform:withdraw:manage");
    const admin2 = await createAdminSessionWithPlatformPermissions("platform:withdraw:manage");
    const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR);
    const creator = await createUser();
    const bankAccount = await createVerifiedBankAccount(creator.id);
    const withdrawRequest = await createWithdrawRequest(
      creator,
      bankAccount.id,
      policy.id,
      90_000,
      {
        status: WithdrawRequestStatus.UNDER_REVIEW,
        requiresSecondSignOff: true,
      },
    );

    const firstSignOff = await request(testApp)
      .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/approve`)
      .set("Authorization", admin1.authHeader)
      .send({ identityCrossCheckConfirmed: true });
    expect(firstSignOff.status).toBe(HTTP_STATUS.OK);

    const stillUnderReview = await prisma.withdrawRequest.findUniqueOrThrow({
      where: { id: withdrawRequest.id },
    });
    expect(stillUnderReview.status).toBe(WithdrawRequestStatus.UNDER_REVIEW);
    expect(stillUnderReview.firstApprovedById).toBe(admin1.userId);

    const sameAdminAgain = await request(testApp)
      .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/approve`)
      .set("Authorization", admin1.authHeader)
      .send({});
    expect(sameAdminAgain.status).toBe(HTTP_STATUS.CONFLICT);
    expect(sameAdminAgain.body.code).toBe("SAME_ADMIN_SIGN_OFF");

    const secondAdmin = await request(testApp)
      .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/approve`)
      .set("Authorization", admin2.authHeader)
      .send({ identityCrossCheckConfirmed: true });
    expect(secondAdmin.status).toBe(HTTP_STATUS.OK);

    const finalRequest = await prisma.withdrawRequest.findUniqueOrThrow({
      where: { id: withdrawRequest.id },
    });
    expect(finalRequest.status).toBe(WithdrawRequestStatus.APPROVED);
    expect(finalRequest.reviewedById).toBe(admin2.userId);
  });

  it("rejects re-approving an already-approved request", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:withdraw:manage",
    );
    const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR);
    const creator = await createUser();
    const bankAccount = await createVerifiedBankAccount(creator.id);
    const withdrawRequest = await createWithdrawRequest(creator, bankAccount.id, policy.id, 1000);

    await request(testApp)
      .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/approve`)
      .set("Authorization", authHeader)
      .send({ identityCrossCheckConfirmed: true });

    const response = await request(testApp)
      .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/approve`)
      .set("Authorization", authHeader)
      .send({});

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(response.body.code).toBe("INVALID_TRANSITION");
  });
});

describe("PATCH /api/withdraw/admin/requests/:id/reject", () => {
  it("rejects a pending request with a reason", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:withdraw:manage",
    );
    const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR);
    const creator = await createUser();
    const bankAccount = await createVerifiedBankAccount(creator.id);
    const withdrawRequest = await createWithdrawRequest(creator, bankAccount.id, policy.id, 1000);

    const response = await request(testApp)
      .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/reject`)
      .set("Authorization", authHeader)
      .send({ reason: "Suspicious activity" });

    expect(response.status).toBe(HTTP_STATUS.OK);
    const updated = await prisma.withdrawRequest.findUniqueOrThrow({
      where: { id: withdrawRequest.id },
    });
    expect(updated.status).toBe(WithdrawRequestStatus.REJECTED);
    expect(updated.rejectionReason).toBe("Suspicious activity");
  });
});

describe("PATCH /api/withdraw/admin/requests/:id/mark-paid", () => {
  it("claims AVAILABLE commissions oldest-first and creates ledger entries", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:withdraw:manage",
    );
    const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR);
    const creator = await createUser();
    const bankAccount = await createVerifiedBankAccount(creator.id);
    const commissionA = await grantAvailableCommission(creator.id, 600);
    const commissionB = await grantAvailableCommission(creator.id, 600);

    const withdrawRequest = await createWithdrawRequest(creator, bankAccount.id, policy.id, 1000, {
      status: WithdrawRequestStatus.APPROVED,
    });

    const response = await request(testApp)
      .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/mark-paid`)
      .set("Authorization", authHeader)
      .send({ referenceNote: "TXN123" });

    expect(response.status).toBe(HTTP_STATUS.OK);

    const updatedRequest = await prisma.withdrawRequest.findUniqueOrThrow({
      where: { id: withdrawRequest.id },
    });
    expect(updatedRequest.status).toBe(WithdrawRequestStatus.PAID);
    expect(updatedRequest.referenceNote).toBe("TXN123");

    const claimedCommissionA = await prisma.creatorCommission.findUniqueOrThrow({
      where: { id: commissionA.id },
    });
    const claimedCommissionB = await prisma.creatorCommission.findUniqueOrThrow({
      where: { id: commissionB.id },
    });
    expect(claimedCommissionA.status).toBe(CommissionStatus.PAID);
    expect(claimedCommissionB.status).toBe(CommissionStatus.PAID);

    const ledgerEntries = await prisma.withdrawRequestLedgerEntry.findMany({
      where: { withdrawRequestId: withdrawRequest.id },
    });
    expect(ledgerEntries).toHaveLength(2);
  });

  it("claims released offer money together with commission, oldest first", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:withdraw:manage",
    );
    const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR);
    const creator = await createUser();
    const bankAccount = await createVerifiedBankAccount(creator.id);
    const releasedOffer = await grantReleasedOfferPayout(creator.id, 700);
    const commission = await grantAvailableCommission(creator.id, 600);

    const withdrawRequest = await createWithdrawRequest(creator, bankAccount.id, policy.id, 1200, {
      status: WithdrawRequestStatus.APPROVED,
    });

    const response = await request(testApp)
      .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/mark-paid`)
      .set("Authorization", authHeader)
      .send({ referenceNote: "TXN-OFFER" });

    expect(response.status).toBe(HTTP_STATUS.OK);
    const [paidOffer, paidCommission, ledgerEntries] = await Promise.all([
      prisma.outfitOffer.findUniqueOrThrow({ where: { id: releasedOffer.id } }),
      prisma.creatorCommission.findUniqueOrThrow({ where: { id: commission.id } }),
      prisma.withdrawRequestLedgerEntry.findMany({
        where: { withdrawRequestId: withdrawRequest.id },
      }),
    ]);
    expect(paidOffer.payoutStatus).toBe(OutfitOfferPayoutStatus.PAID);
    expect(paidOffer.paidOutAt).not.toBeNull();
    expect(paidCommission.status).toBe(CommissionStatus.PAID);
    expect(ledgerEntries.map(({ entryKind }) => entryKind).sort()).toEqual([
      LedgerEntryKind.CREATOR_COMMISSION,
      LedgerEntryKind.OFFER_PAYOUT,
    ]);
    expect(ledgerEntries.find(({ outfitOfferId }) => outfitOfferId)?.outfitOfferId).toBe(
      releasedOffer.id,
    );
  });

  it("keeps the unpaid part of a claimed row spendable by the next withdrawals", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:withdraw:manage",
    );
    const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR);
    const creator = await createUser();
    const bankAccount = await createVerifiedBankAccount(creator.id);
    const olderCommission = await grantAvailableCommission(creator.id, 1000);
    const newerCommission = await grantAvailableCommission(creator.id, 1000);
    const payApprovedWithdrawal = async (amount: number) => {
      const withdrawRequest = await createWithdrawRequest(
        creator,
        bankAccount.id,
        policy.id,
        amount,
        { status: WithdrawRequestStatus.APPROVED },
      );
      const response = await request(testApp)
        .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/mark-paid`)
        .set("Authorization", authHeader)
        .send({ referenceNote: "TXN-PARTIAL" });
      expect(response.status).toBe(HTTP_STATUS.OK);
      return prisma.withdrawRequest.findUniqueOrThrow({ where: { id: withdrawRequest.id } });
    };
    const findCommissionStatus = async (id: string) =>
      (await prisma.creatorCommission.findUniqueOrThrow({ where: { id } })).status;
    const owner = { ownerType: "CREATOR", creatorId: creator.id } as const;

    const firstPaid = await payApprovedWithdrawal(600);
    expect(firstPaid.claimedAmount).toBe(1000);
    expect(await withdrawRepository.sumUnspentClaimedAmount(owner)).toBe(400);
    expect(await findCommissionStatus(newerCommission.id)).toBe(CommissionStatus.AVAILABLE);

    const secondPaid = await payApprovedWithdrawal(400);
    expect(secondPaid.claimedAmount).toBe(0);
    expect(await findCommissionStatus(olderCommission.id)).toBe(CommissionStatus.PAID);
    expect(await findCommissionStatus(newerCommission.id)).toBe(CommissionStatus.AVAILABLE);
    expect(await withdrawRepository.sumUnspentClaimedAmount(owner)).toBe(0);

    const thirdPaid = await payApprovedWithdrawal(1000);
    expect(thirdPaid.claimedAmount).toBe(1000);
    expect(await findCommissionStatus(newerCommission.id)).toBe(CommissionStatus.PAID);
  });

  it("fails cleanly when there aren't enough available rows, leaving the request APPROVED", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:withdraw:manage",
    );
    const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR);
    const creator = await createUser();
    const bankAccount = await createVerifiedBankAccount(creator.id);
    await grantAvailableCommission(creator.id, 200);

    const withdrawRequest = await createWithdrawRequest(creator, bankAccount.id, policy.id, 1000, {
      status: WithdrawRequestStatus.APPROVED,
    });

    const response = await request(testApp)
      .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/mark-paid`)
      .set("Authorization", authHeader)
      .send({ referenceNote: "TXN123" });

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(response.body.code).toBe("INSUFFICIENT_LEDGER_ROWS");

    const updated = await prisma.withdrawRequest.findUniqueOrThrow({
      where: { id: withdrawRequest.id },
    });
    expect(updated.status).toBe(WithdrawRequestStatus.APPROVED);
  });

  it("rejects marking a non-approved request paid", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:withdraw:manage",
    );
    const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR);
    const creator = await createUser();
    const bankAccount = await createVerifiedBankAccount(creator.id);
    const withdrawRequest = await createWithdrawRequest(creator, bankAccount.id, policy.id, 1000);

    const response = await request(testApp)
      .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/mark-paid`)
      .set("Authorization", authHeader)
      .send({ referenceNote: "TXN123" });

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(response.body.code).toBe("INVALID_TRANSITION");
  });

  const createBrandWithAvailablePayout = async () => {
    const admin = await createAdminSessionWithPlatformPermissions("platform:withdraw:manage");
    const policy = await createOpenPolicy(WithdrawOwnerType.BUSINESS);
    const brand = await prisma.brand.create({
      data: {
        name: `Payout Brand ${randomUUID().slice(0, 6)}`,
        contactName: "Contact",
        email: `${randomUUID()}@brand.outfiqe.test`,
        phone: uniquePhone(),
        instagram: `@${randomUUID().slice(0, 8)}`,
      },
    });
    const member = await createUser(UserRole.BRAND_OWNER);
    await prisma.brandMembership.create({
      data: { userId: member.id, brandId: brand.id, role: BrandRole.OWNER },
    });
    const bank = await createBank();
    const brandBankAccount = await prisma.brandBankAccount.create({
      data: {
        brandId: brand.id,
        bankId: bank.id,
        accountName: "Brand Account",
        accountNumberCiphertext: "fake.fake.fake",
        accountNumberLast4: "5678",
        branchName: "Branch",
        isDefault: true,
        isVerified: true,
      },
    });
    const rule = await prisma.platformCommissionRule.create({
      data: { isActive: true, updatedById: admin.userId },
    });
    const buyer = await createUser(UserRole.CUSTOMER);
    const product = await prisma.product.create({
      data: {
        brandId: brand.id,
        name: "Item",
        price: 1000,
        productTypeId: await ensureProductType(),
        status: ProductStatus.APPROVED,
      },
    });
    const size = await prisma.productSize.create({
      data: { productId: product.id, label: "M", stock: 5 },
    });
    const order = await prisma.order.create({
      data: {
        userId: buyer.id,
        fullName: "Buyer",
        phone: uniquePhone(),
        address: "Somewhere",
        city: "Kathmandu",
        paymentMethod: PaymentMethod.COD,
        subtotal: 1000,
        deliveryFee: 0,
        total: 1000,
        items: {
          create: [
            {
              productId: product.id,
              sizeId: size.id,
              qty: 1,
              unitPrice: 1000,
              listUnitPrice: 1000,
            },
          ],
        },
      },
      include: { items: true },
    });
    const orderItemId = order.items[0]?.id;
    if (!orderItemId) throw new Error("order item not created");
    const brandPayout = await prisma.brandPayout.create({
      data: {
        orderItemId,
        brandId: brand.id,
        commissionRuleId: rule.id,
        grossAmount: 1000,
        platformFee: 0,
        gatewayFee: 0,
        netAmount: 1000,
        status: BrandPayoutStatus.AVAILABLE,
        createdAt: new Date("2026-09-01T00:00:00.000Z"),
      },
    });

    const createApprovedBusinessRequest = (amount: number) =>
      prisma.withdrawRequest.create({
        data: {
          ownerType: WithdrawOwnerType.BUSINESS,
          brandId: brand.id,
          requestedById: member.id,
          brandBankAccountId: brandBankAccount.id,
          policyId: policy.id,
          amount,
          status: WithdrawRequestStatus.APPROVED,
        },
      });

    return { brand, orderItemId, brandPayout, createApprovedBusinessRequest };
  };

  it("claims AVAILABLE brand payouts for a business request", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:withdraw:manage",
    );
    const { brandPayout, createApprovedBusinessRequest } = await createBrandWithAvailablePayout();
    const withdrawRequest = await createApprovedBusinessRequest(1000);

    const response = await request(testApp)
      .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/mark-paid`)
      .set("Authorization", authHeader)
      .send({ referenceNote: "TXN456" });

    expect(response.status).toBe(HTTP_STATUS.OK);
    const updatedPayout = await prisma.brandPayout.findUniqueOrThrow({
      where: { id: brandPayout.id },
    });
    expect(updatedPayout.status).toBe(BrandPayoutStatus.WITHDRAWN);
  });

  it("claims a brand's build commission together with its payouts, oldest first", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:withdraw:manage",
    );
    const { brand, orderItemId, brandPayout, createApprovedBusinessRequest } =
      await createBrandWithAvailablePayout();
    const buildTier = await prisma.commissionTier.create({
      data: { scope: CommissionScope.OUTFIT_BUILD, minPrice: 0, maxPrice: null, amount: 60 },
    });
    const buildCommission = await prisma.creatorCommission.create({
      data: {
        recipientBrandId: brand.id,
        orderItemId,
        source: CommissionSource.OUTFIT_BUILD,
        tierId: buildTier.id,
        amount: 60,
        status: CommissionStatus.AVAILABLE,
        createdAt: new Date("2026-09-02T00:00:00.000Z"),
      },
    });
    const withdrawRequest = await createApprovedBusinessRequest(1060);

    const response = await request(testApp)
      .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/mark-paid`)
      .set("Authorization", authHeader)
      .send({ referenceNote: "TXN789" });

    expect(response.status).toBe(HTTP_STATUS.OK);
    const [updatedPayout, updatedCommission, ledgerEntries] = await Promise.all([
      prisma.brandPayout.findUniqueOrThrow({ where: { id: brandPayout.id } }),
      prisma.creatorCommission.findUniqueOrThrow({ where: { id: buildCommission.id } }),
      prisma.withdrawRequestLedgerEntry.findMany({
        where: { withdrawRequestId: withdrawRequest.id },
      }),
    ]);
    expect(updatedPayout.status).toBe(BrandPayoutStatus.WITHDRAWN);
    expect(updatedCommission.status).toBe(CommissionStatus.PAID);
    expect(ledgerEntries.map(({ entryKind }) => entryKind).sort()).toEqual([
      LedgerEntryKind.BRAND_PAYOUT,
      LedgerEntryKind.CREATOR_COMMISSION,
    ]);
  });

  describe("a held brand build commission", () => {
    const createHeldBuildCommission = async (brandId: string, orderItemId: string) => {
      const buildTier = await prisma.commissionTier.create({
        data: { scope: CommissionScope.OUTFIT_BUILD, minPrice: 0, maxPrice: null, amount: 60 },
      });
      return prisma.creatorCommission.create({
        data: {
          recipientBrandId: brandId,
          orderItemId,
          source: CommissionSource.OUTFIT_BUILD,
          tierId: buildTier.id,
          amount: 60,
          status: CommissionStatus.AVAILABLE,
          heldAt: new Date("2026-09-03T00:00:00.000Z"),
          heldReason: "Disputed by the brand",
          createdAt: new Date("2026-09-02T00:00:00.000Z"),
        },
      });
    };

    it("is not counted in the brand's available balance", async () => {
      const { brand, orderItemId } = await createBrandWithAvailablePayout();
      await createHeldBuildCommission(brand.id, orderItemId);

      const availableBalance = await getAvailableLedgerBalance({
        ownerType: "BUSINESS",
        brandId: brand.id,
      });

      expect(availableBalance).toBe(1000);
    });

    it("is not claimed by mark-paid and stays AVAILABLE and held", async () => {
      const { authHeader } = await createAdminSessionWithPlatformPermissions(
        "platform:withdraw:manage",
      );
      const { brand, orderItemId, brandPayout, createApprovedBusinessRequest } =
        await createBrandWithAvailablePayout();
      const heldCommission = await createHeldBuildCommission(brand.id, orderItemId);
      const withdrawRequest = await createApprovedBusinessRequest(1000);

      const response = await request(testApp)
        .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/mark-paid`)
        .set("Authorization", authHeader)
        .send({ referenceNote: "TXN-HELD" });

      expect(response.status).toBe(HTTP_STATUS.OK);
      const [updatedPayout, updatedCommission] = await Promise.all([
        prisma.brandPayout.findUniqueOrThrow({ where: { id: brandPayout.id } }),
        prisma.creatorCommission.findUniqueOrThrow({ where: { id: heldCommission.id } }),
      ]);
      expect(updatedPayout.status).toBe(BrandPayoutStatus.WITHDRAWN);
      expect(updatedCommission.status).toBe(CommissionStatus.AVAILABLE);
      expect(updatedCommission.heldAt).not.toBeNull();
    });

    it("cannot cover a request on its own, and becomes payable once released", async () => {
      const { authHeader } = await createAdminSessionWithPlatformPermissions(
        "platform:withdraw:manage",
      );
      const { brand, orderItemId, createApprovedBusinessRequest } =
        await createBrandWithAvailablePayout();
      const heldCommission = await createHeldBuildCommission(brand.id, orderItemId);
      const withdrawRequest = await createApprovedBusinessRequest(1060);
      const markPaid = () =>
        request(testApp)
          .patch(`/api/withdraw/admin/requests/${withdrawRequest.id}/mark-paid`)
          .set("Authorization", authHeader)
          .send({ referenceNote: "TXN-RELEASE" });

      const blockedResponse = await markPaid();

      expect(blockedResponse.status).toBe(HTTP_STATUS.CONFLICT);
      expect(blockedResponse.body.code).toBe("INSUFFICIENT_LEDGER_ROWS");

      await commissionRepository.release(heldCommission.id);
      const releasedResponse = await markPaid();

      expect(releasedResponse.status).toBe(HTTP_STATUS.OK);
      const paidCommission = await prisma.creatorCommission.findUniqueOrThrow({
        where: { id: heldCommission.id },
      });
      expect(paidCommission.status).toBe(CommissionStatus.PAID);
    });

    it("is never marked paid by the repository even when its id is passed", async () => {
      const { brand, orderItemId } = await createBrandWithAvailablePayout();
      const heldCommission = await createHeldBuildCommission(brand.id, orderItemId);

      const paidCount = await commissionRepository.markAvailableAsPaid(prisma, [heldCommission.id]);

      expect(paidCount).toBe(0);
      const unchanged = await prisma.creatorCommission.findUniqueOrThrow({
        where: { id: heldCommission.id },
      });
      expect(unchanged.status).toBe(CommissionStatus.AVAILABLE);
    });
  });
});

describe("GET /api/withdraw/admin/requests", () => {
  it("filters by status and includes the owner name", async () => {
    const { authHeader } = await createAdminSession();
    const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR);
    const creator = await createUser();
    const bankAccount = await createVerifiedBankAccount(creator.id);
    await createWithdrawRequest(creator, bankAccount.id, policy.id, 1000);
    await createWithdrawRequest(creator, bankAccount.id, policy.id, 500, {
      status: WithdrawRequestStatus.REJECTED,
      rejectionReason: "test",
      reviewedAt: new Date(),
    });

    const response = await request(testApp)
      .get("/api/withdraw/admin/requests")
      .query({ status: "PENDING" })
      .set("Authorization", authHeader);

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data.items).toHaveLength(1);
    expect(response.body.data.items[0].ownerName).toBe(creator.name);
    expect(response.body.data.items[0].bankAccountLast4).toBe("1234");
    expect(response.body.data.items[0].bankAccountId).toBe(bankAccount.id);
    expect(response.body.data.items[0].qrCodeImageUrl).toBe("https://cdn.outfiqe.test/bank-qr.png");
  });

  it("lists every owner type's requests when no status filter is given", async () => {
    const { authHeader } = await createAdminSession();
    const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR);
    const creator = await createUser();
    const bankAccount = await createVerifiedBankAccount(creator.id);
    await createWithdrawRequest(creator, bankAccount.id, policy.id, 1000);

    const brand = await prisma.brand.create({
      data: {
        name: `List Brand ${randomUUID().slice(0, 6)}`,
        contactName: "Contact",
        email: `${randomUUID()}@brand.outfiqe.test`,
        phone: uniquePhone(),
        instagram: `@${randomUUID().slice(0, 8)}`,
      },
    });
    const member = await createUser(UserRole.BRAND_OWNER);
    await prisma.brandMembership.create({
      data: { userId: member.id, brandId: brand.id, role: BrandRole.OWNER },
    });
    const bank = await createBank();
    const brandBankAccount = await prisma.brandBankAccount.create({
      data: {
        brandId: brand.id,
        bankId: bank.id,
        accountName: "Brand Account",
        accountNumberCiphertext: "fake.fake.fake",
        accountNumberLast4: "9012",
        branchName: "Branch",
        isDefault: true,
        isVerified: true,
      },
    });
    const businessPolicy = await createOpenPolicy(WithdrawOwnerType.BUSINESS);
    await prisma.withdrawRequest.create({
      data: {
        ownerType: WithdrawOwnerType.BUSINESS,
        brandId: brand.id,
        requestedById: member.id,
        brandBankAccountId: brandBankAccount.id,
        policyId: businessPolicy.id,
        amount: 2000,
      },
    });

    const response = await request(testApp)
      .get("/api/withdraw/admin/requests")
      .set("Authorization", authHeader);

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data.items).toHaveLength(2);
    const businessItem = response.body.data.items.find(
      (item: { ownerType: string }) => item.ownerType === "BUSINESS",
    );
    expect(businessItem.ownerName).toBe(brand.name);
    expect(businessItem.bankAccountLast4).toBe("9012");
  });

  it("pages through the admin request list with a cursor", async () => {
    const { authHeader } = await createAdminSession();
    const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR);
    const creator = await createUser();
    const bankAccount = await createVerifiedBankAccount(creator.id);
    await createWithdrawRequest(creator, bankAccount.id, policy.id, 1000);
    await createWithdrawRequest(creator, bankAccount.id, policy.id, 500);

    const firstPage = await request(testApp)
      .get("/api/withdraw/admin/requests")
      .query({ limit: 1 })
      .set("Authorization", authHeader);

    expect(firstPage.status).toBe(HTTP_STATUS.OK);
    expect(firstPage.body.data.items).toHaveLength(1);
    expect(firstPage.body.data.nextCursor).not.toBeNull();

    const secondPage = await request(testApp)
      .get("/api/withdraw/admin/requests")
      .query({ limit: 1, cursor: firstPage.body.data.nextCursor })
      .set("Authorization", authHeader);

    expect(secondPage.status).toBe(HTTP_STATUS.OK);
    expect(secondPage.body.data.items).toHaveLength(1);
    expect(secondPage.body.data.items[0].id).not.toBe(firstPage.body.data.items[0].id);
  });
});

describe("PUT /api/withdraw/admin/policy", () => {
  it("creates a new active version for the given ownerType and deactivates the previous one", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:withdraw:manage",
    );
    const original = await createOpenPolicy(WithdrawOwnerType.CREATOR, { minAmount: 500 });
    const otherOwnerPolicy = await createOpenPolicy(WithdrawOwnerType.BUSINESS, {
      minAmount: 3000,
    });

    const response = await request(testApp)
      .put("/api/withdraw/admin/policy")
      .set("Authorization", authHeader)
      .send({
        ownerType: "CREATOR",
        minAmount: 1000,
        maxAmount: 200_000,
        windowType: "MONTHLY",
        windowValue: 5,
        maxAttemptsPerWindow: 1,
        cooldownAfterRejectionDays: 7,
        processingNoteText: "Updated note.",
      });

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data.minAmount).toBe(1000);

    const previous = await prisma.withdrawPolicy.findUniqueOrThrow({ where: { id: original.id } });
    expect(previous.isActive).toBe(false);

    const active = await prisma.withdrawPolicy.findFirstOrThrow({
      where: { ownerType: WithdrawOwnerType.CREATOR, isActive: true },
    });
    expect(active.minAmount).toBe(1000);

    const untouchedBusinessPolicy = await prisma.withdrawPolicy.findUniqueOrThrow({
      where: { id: otherOwnerPolicy.id },
    });
    expect(untouchedBusinessPolicy.isActive).toBe(true);
  });
});
