import { randomUUID } from "node:crypto";

import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EMAILED_CODE_MAX_ATTEMPTS } from "#constants/emailed-code.constants.js";
import { EmailedCodePurpose } from "#constants/enums/emailed-code.enum.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  BankAccountVerificationMethod,
  BankQrCheckReason,
  BankQrCheckStatus,
  BankType,
  BrandActivityAction,
  BrandRole,
  UserRole,
} from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import { brandActivityRepository } from "#modules/brand-activity/brand-activity.repository.js";
import { redis } from "#redis/redis.client.js";
import { redisKeys } from "#redis/redis.keys.js";
import {
  uploadAccountJsonQrImage,
  uploadBankQrImage,
  uploadImageWithoutQr,
  uploadQrImageWithText,
} from "#test/integration/bank-qr-fixtures.js";
import { grantPlatformStaffMembership } from "#test/integration/crm-fixtures.js";
import { seedEmailedCode, TEST_EMAILED_CODE } from "#test/integration/emailed-code-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";

const { sendEmailMock } = vi.hoisted(() => ({ sendEmailMock: vi.fn() }));

const BANK_DETAILS_PURPOSE = EmailedCodePurpose.BRAND_BANK_DETAILS;
const WRONG_CODE = "000000";

vi.mock("#lib/email.utils.js", () => ({ sendEmail: sendEmailMock }));

beforeEach(async () => {
  await redis.flushdb();
  sendEmailMock.mockReset();
  sendEmailMock.mockResolvedValue(true);
});

const authHeaderFor = (userId: string, role: UserRole) => {
  const { accessToken } = generateTokenpair({ sub: userId, role });
  return `Bearer ${accessToken}`;
};

const createUser = async (overrides: Partial<{ role: UserRole }> = {}) => {
  const suffix = randomUUID().slice(0, 8);
  const user = await prisma.user.create({
    data: {
      email: `brand-bank-tester-${suffix}@outfiqe.test`,
      name: "Brand Tester",
      handle: `brand-bank-tester-${suffix}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      role: overrides.role ?? UserRole.BRAND_OWNER,
    },
  });
  await seedEmailedCode(BANK_DETAILS_PURPOSE, user.id);
  return user;
};

const createAdmin = async () => {
  const admin = await createUser({ role: UserRole.ADMIN });
  await grantPlatformStaffMembership(admin.id);
  return admin;
};

const createBrand = () =>
  prisma.brand.create({
    data: {
      name: `Test Brand ${randomUUID().slice(0, 6)}`,
      contactName: "Kastha Contact",
      email: `${randomUUID()}@brand.outfiqe.test`,
      phone: uniquePhone(),
      instagram: `@${randomUUID().slice(0, 8)}`,
    },
  });

const createMember = async (brandId: string, role: BrandRole = BrandRole.OWNER) => {
  const user = await createUser();
  await prisma.brandMembership.create({ data: { userId: user.id, brandId, role } });
  return user;
};

const createBank = (swiftCode: string | null = null) =>
  prisma.nepalBank.create({
    data: {
      name: `Test Bank ${randomUUID().slice(0, 6)}`,
      code: randomUUID().slice(0, 8).toUpperCase(),
      swiftCode,
      type: BankType.COMMERCIAL,
      isActive: true,
    },
  });

const uniqueSwiftCode = () => `T${randomUUID().replace(/-/g, "").slice(0, 7).toUpperCase()}`;

const NOT_A_PAYMENT_QR_TEXT = "https://bank.example.com/scan-to-pay";
const VALIDATION_ERROR_STATUS = HTTP_STATUS.UNPROCESSABLE_ENTITY;

const validBody = async (bankId: string, overrides: Partial<Record<string, string>> = {}) => ({
  bankId,
  accountName: "Kastha Contact",
  accountNumber: "1234567890",
  confirmAccountNumber: "1234567890",
  branchName: "Kamaladi",
  qrCodeImageUrl: overrides.qrCodeImageUrl ?? (await uploadQrImageWithText(NOT_A_PAYMENT_QR_TEXT)),
  code: TEST_EMAILED_CODE,
  ...overrides,
});

describe("POST /api/brand-bank-accounts", () => {
  it("creates a brand bank account, masks the number, and defaults the first account", async () => {
    const brand = await createBrand();
    const member = await createMember(brand.id);
    const bank = await createBank();

    const response = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(member.id, UserRole.BRAND_OWNER))
      .send(await validBody(bank.id));

    expect(response.status).toBe(HTTP_STATUS.CREATED);
    expect(response.body.data.bankAccount.accountNumberLast4).toBe("7890");
    expect(response.body.data.bankAccount.isDefault).toBe(true);
    expect(response.body.data.nameMismatch).toBe(false);

    const stored = await prisma.brandBankAccount.findFirstOrThrow({ where: { brandId: brand.id } });
    expect(stored.accountNumberCiphertext).not.toContain("1234567890");
  });

  it("flags a name mismatch against the brand's contact name", async () => {
    const brand = await createBrand();
    const member = await createMember(brand.id);
    const bank = await createBank();

    const response = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(member.id, UserRole.BRAND_OWNER))
      .send(await validBody(bank.id, { accountName: "Someone Else" }));

    expect(response.status).toBe(HTTP_STATUS.CREATED);
    expect(response.body.data.nameMismatch).toBe(true);
  });

  it("refuses a brand member who isn't the owner", async () => {
    const brand = await createBrand();
    const staff = await createMember(brand.id, BrandRole.STAFF);
    const bank = await createBank();

    const response = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(staff.id, UserRole.BRAND_OWNER))
      .send(await validBody(bank.id));

    expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
    expect(response.body.code).toBe("BRAND_PERMISSION_DENIED");
    expect(await prisma.brandBankAccount.count({ where: { brandId: brand.id } })).toBe(0);
  });

  it("404s a user with no brand membership", async () => {
    const outsider = await createUser();
    const bank = await createBank();

    const response = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(outsider.id, UserRole.BRAND_OWNER))
      .send(await validBody(bank.id));

    expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
  });
});

describe("POST /api/brand-bank-accounts QR check", () => {
  it("verifies the account straight away when the QR shows the same name and number", async () => {
    const brand = await createBrand();
    const member = await createMember(brand.id);
    const bank = await createBank();
    const qrCodeImageUrl = await uploadBankQrImage({
      accountName: "Kastha Contact",
      accountNumber: "1234567890",
    });

    const response = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(member.id, UserRole.BRAND_OWNER))
      .send(await validBody(bank.id, { qrCodeImageUrl }));

    expect(response.status).toBe(HTTP_STATUS.CREATED);
    expect(response.body.data.bankAccount.isVerified).toBe(true);

    const stored = await prisma.brandBankAccount.findFirstOrThrow({ where: { brandId: brand.id } });
    expect(stored).toMatchObject({
      isVerified: true,
      verifiedById: null,
      verificationMethod: BankAccountVerificationMethod.QR_MATCH,
      qrCheckStatus: BankQrCheckStatus.MATCHED,
    });
  });

  it("saves the account for admin review when the QR shows a shop name", async () => {
    const brand = await createBrand();
    const member = await createMember(brand.id);
    const bank = await createBank();
    const qrCodeImageUrl = await uploadBankQrImage({ accountName: "Kastha Fashion Store" });

    const response = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(member.id, UserRole.BRAND_OWNER))
      .send(await validBody(bank.id, { qrCodeImageUrl }));

    expect(response.status).toBe(HTTP_STATUS.CREATED);

    const stored = await prisma.brandBankAccount.findFirstOrThrow({ where: { brandId: brand.id } });
    expect(stored).toMatchObject({
      isVerified: false,
      qrCheckStatus: BankQrCheckStatus.NEEDS_REVIEW,
      qrCheckReason: BankQrCheckReason.NAME_DIFFERS,
    });
  });

  it("refuses a photo with no QR code in it and saves nothing", async () => {
    const brand = await createBrand();
    const member = await createMember(brand.id);
    const bank = await createBank();
    const qrCodeImageUrl = await uploadImageWithoutQr();

    const response = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(member.id, UserRole.BRAND_OWNER))
      .send(await validBody(bank.id, { qrCodeImageUrl }));

    expect(response.status).toBe(VALIDATION_ERROR_STATUS);
    expect(response.body.code).toBe("BANK_QR_NOT_FOUND");
    expect(await prisma.brandBankAccount.count({ where: { brandId: brand.id } })).toBe(0);
  });

  it("refuses a QR image url that is not one of our uploads", async () => {
    const brand = await createBrand();
    const member = await createMember(brand.id);
    const bank = await createBank();

    const response = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(member.id, UserRole.BRAND_OWNER))
      .send(
        await validBody(bank.id, { qrCodeImageUrl: "https://cdn.outfiqe.test/brand-bank-qr.png" }),
      );

    expect(response.status).toBe(VALIDATION_ERROR_STATUS);
    expect(response.body.code).toBe("BANK_QR_IMAGE_NOT_UPLOADED");
  });
});

describe("POST /api/brand-bank-accounts with a bank account JSON QR", () => {
  it("verifies the account when the QR shows the same name, number and bank", async () => {
    const brand = await createBrand();
    const member = await createMember(brand.id);
    const swiftCode = uniqueSwiftCode();
    const bank = await createBank(swiftCode);
    const qrCodeImageUrl = await uploadAccountJsonQrImage({
      accountName: "KASTHA CONTACT",
      accountNumber: "1234567890",
      bankCode: swiftCode,
    });

    const response = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(member.id, UserRole.BRAND_OWNER))
      .send(await validBody(bank.id, { qrCodeImageUrl }));

    expect(response.status).toBe(HTTP_STATUS.CREATED);
    const stored = await prisma.brandBankAccount.findFirstOrThrow({ where: { brandId: brand.id } });
    expect(stored).toMatchObject({
      isVerified: true,
      verificationMethod: BankAccountVerificationMethod.QR_MATCH,
    });
  });
});

describe("GET /api/brand-bank-accounts", () => {
  it("lists the owner's accounts and refuses other brand members", async () => {
    const brand = await createBrand();
    const owner = await createMember(brand.id, BrandRole.OWNER);
    const staff = await createMember(brand.id, BrandRole.STAFF);
    const bank = await createBank();

    await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(owner.id, UserRole.BRAND_OWNER))
      .send(await validBody(bank.id));

    const ownerResponse = await request(testApp)
      .get("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(owner.id, UserRole.BRAND_OWNER));
    const staffResponse = await request(testApp)
      .get("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(staff.id, UserRole.BRAND_OWNER));

    expect(ownerResponse.status).toBe(HTTP_STATUS.OK);
    expect(ownerResponse.body.data).toHaveLength(1);
    expect(staffResponse.status).toBe(HTTP_STATUS.FORBIDDEN);
  });
});

describe("PATCH /api/brand-bank-accounts/:id/default", () => {
  it("swaps the default between two of the brand's own accounts", async () => {
    const brand = await createBrand();
    const member = await createMember(brand.id);
    const bank = await createBank();
    const authHeader = authHeaderFor(member.id, UserRole.BRAND_OWNER);

    const first = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeader)
      .send(
        await validBody(bank.id, {
          accountNumber: "1111111111",
          confirmAccountNumber: "1111111111",
        }),
      );
    await seedEmailedCode(BANK_DETAILS_PURPOSE, member.id);
    const second = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeader)
      .send(
        await validBody(bank.id, {
          accountNumber: "2222222222",
          confirmAccountNumber: "2222222222",
        }),
      );

    const secondId = second.body.data.bankAccount.id;
    await seedEmailedCode(BANK_DETAILS_PURPOSE, member.id);
    await request(testApp)
      .patch(`/api/brand-bank-accounts/${secondId}/default`)
      .set("Authorization", authHeader)
      .send({ code: TEST_EMAILED_CODE });

    const accounts = await prisma.brandBankAccount.findMany({ where: { brandId: brand.id } });
    const byId = new Map(accounts.map((account) => [account.id, account.isDefault]));
    expect(byId.get(secondId)).toBe(true);
    expect(byId.get(first.body.data.bankAccount.id)).toBe(false);
  });

  it("404s when the account doesn't belong to the caller's brand", async () => {
    const brand = await createBrand();
    const member = await createMember(brand.id);
    const otherBrand = await createBrand();
    const otherMember = await createMember(otherBrand.id);
    const bank = await createBank();

    const created = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(member.id, UserRole.BRAND_OWNER))
      .send(await validBody(bank.id));

    const response = await request(testApp)
      .patch(`/api/brand-bank-accounts/${created.body.data.bankAccount.id}/default`)
      .set("Authorization", authHeaderFor(otherMember.id, UserRole.BRAND_OWNER))
      .send({ code: TEST_EMAILED_CODE });

    expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
  });
});

describe("admin brand bank account actions", () => {
  it("verify requires admin and marks the account verified", async () => {
    const brand = await createBrand();
    const member = await createMember(brand.id);
    const admin = await createAdmin();
    const bank = await createBank();

    const created = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(member.id, UserRole.BRAND_OWNER))
      .send(await validBody(bank.id));
    const id = created.body.data.bankAccount.id;

    const forbidden = await request(testApp)
      .patch(`/api/brand-bank-accounts/${id}/verify`)
      .set("Authorization", authHeaderFor(member.id, UserRole.BRAND_OWNER));
    expect(forbidden.status).toBe(HTTP_STATUS.FORBIDDEN);

    const response = await request(testApp)
      .patch(`/api/brand-bank-accounts/${id}/verify`)
      .set("Authorization", authHeaderFor(admin.id, UserRole.ADMIN));
    expect(response.status).toBe(HTTP_STATUS.OK);

    const stored = await prisma.brandBankAccount.findUniqueOrThrow({ where: { id } });
    expect(stored.isVerified).toBe(true);
    expect(stored.verificationMethod).toBe(BankAccountVerificationMethod.MANUAL);
  });

  it("reveal decrypts the number and writes an audit log entry", async () => {
    const brand = await createBrand();
    const member = await createMember(brand.id);
    const admin = await createAdmin();
    const bank = await createBank();

    const created = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(member.id, UserRole.BRAND_OWNER))
      .send(await validBody(bank.id));
    const id = created.body.data.bankAccount.id;

    const response = await request(testApp)
      .get(`/api/brand-bank-accounts/${id}/reveal`)
      .set("Authorization", authHeaderFor(admin.id, UserRole.ADMIN));

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data.accountNumber).toBe("1234567890");

    const logs = await prisma.brandBankAccountAccessLog.findMany({
      where: { brandBankAccountId: id },
    });
    expect(logs).toHaveLength(1);
    expect(logs[0]?.adminId).toBe(admin.id);
  });

  it("404s verifying a brand bank account that doesn't exist", async () => {
    const admin = await createAdmin();

    const response = await request(testApp)
      .patch(`/api/brand-bank-accounts/${randomUUID()}/verify`)
      .set("Authorization", authHeaderFor(admin.id, UserRole.ADMIN));

    expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
  });

  it("404s revealing a brand bank account that doesn't exist", async () => {
    const admin = await createAdmin();

    const response = await request(testApp)
      .get(`/api/brand-bank-accounts/${randomUUID()}/reveal`)
      .set("Authorization", authHeaderFor(admin.id, UserRole.ADMIN));

    expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
  });
});

describe("GET /api/brand-bank-accounts/admin", () => {
  it("lists accounts with the brand's name and the uploaded QR code, filterable by verified", async () => {
    const brand = await createBrand();
    const member = await createMember(brand.id);
    const admin = await createAdmin();
    const bank = await createBank();

    const created = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(member.id, UserRole.BRAND_OWNER))
      .send(await validBody(bank.id));
    const id = created.body.data.bankAccount.id;

    const pending = await request(testApp)
      .get("/api/brand-bank-accounts/admin?verified=false")
      .set("Authorization", authHeaderFor(admin.id, UserRole.ADMIN));
    expect(pending.status).toBe(HTTP_STATUS.OK);
    const row = pending.body.data.items.find((item: { id: string }) => item.id === id);
    expect(row).toMatchObject({
      ownerName: brand.name,
      qrCodeImageUrl: created.body.data.bankAccount.qrCodeImageUrl,
      isVerified: false,
      verificationMethod: null,
      qrCheckStatus: BankQrCheckStatus.NEEDS_REVIEW,
      qrCheckReason: BankQrCheckReason.NOT_PAYMENT_QR,
    });

    await request(testApp)
      .patch(`/api/brand-bank-accounts/${id}/verify`)
      .set("Authorization", authHeaderFor(admin.id, UserRole.ADMIN));

    const verified = await request(testApp)
      .get("/api/brand-bank-accounts/admin?verified=true")
      .set("Authorization", authHeaderFor(admin.id, UserRole.ADMIN));
    expect(verified.body.data.items.some((item: { id: string }) => item.id === id)).toBe(true);
  });

  it("requires platform access", async () => {
    const outsider = await createUser();

    const response = await request(testApp)
      .get("/api/brand-bank-accounts/admin")
      .set("Authorization", authHeaderFor(outsider.id, UserRole.BRAND_OWNER));

    expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
  });
});

describe("brand activity for bank accounts", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const addAccount = async (
    ownerId: string,
    authHeader: string,
    bankId: string,
    accountNumber: string,
  ) => {
    await seedEmailedCode(BANK_DETAILS_PURPOSE, ownerId);
    return request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeader)
      .send(await validBody(bankId, { accountNumber, confirmAccountNumber: accountNumber }));
  };

  const makeDefault = async (ownerId: string, authHeader: string, accountId: string) => {
    await seedEmailedCode(BANK_DETAILS_PURPOSE, ownerId);
    return request(testApp)
      .patch(`/api/brand-bank-accounts/${accountId}/default`)
      .set("Authorization", authHeader)
      .send({ code: TEST_EMAILED_CODE });
  };

  it("records a new account with the bank and last four digits only", async () => {
    const brand = await createBrand();
    const member = await createMember(brand.id);
    const bank = await createBank();

    const created = await addAccount(
      member.id,
      authHeaderFor(member.id, UserRole.BRAND_OWNER),
      bank.id,
      "1234567890",
    );

    const [entry] = await prisma.brandActivityLog.findMany({
      where: { brandId: brand.id, action: BrandActivityAction.BANK_ACCOUNT_ADDED },
    });
    expect(entry).toMatchObject({
      actorUserId: member.id,
      targetId: created.body.data.bankAccount.id,
      changes: {
        bankName: { from: null, to: bank.name },
        accountNumberLast4: { from: null, to: "7890" },
        isDefault: { from: null, to: true },
      },
    });
    expect(JSON.stringify(entry)).not.toContain("1234567890");
    expect(JSON.stringify(entry)).not.toContain("qrCodeImageUrl");
  });

  it("records making an account the default", async () => {
    const brand = await createBrand();
    const member = await createMember(brand.id);
    const bank = await createBank();
    const authHeader = authHeaderFor(member.id, UserRole.BRAND_OWNER);
    await addAccount(member.id, authHeader, bank.id, "1111111111");
    const second = await addAccount(member.id, authHeader, bank.id, "2222222222");

    await makeDefault(member.id, authHeader, second.body.data.bankAccount.id);

    const [entry] = await prisma.brandActivityLog.findMany({
      where: { brandId: brand.id, action: BrandActivityAction.BANK_ACCOUNT_MADE_DEFAULT },
    });
    expect(entry).toMatchObject({
      targetId: second.body.data.bankAccount.id,
      changes: {
        accountNumberLast4: { from: null, to: "2222" },
        isDefault: { from: false, to: true },
      },
    });
  });

  it("stores no account and no default change when the entry cannot be written", async () => {
    const brand = await createBrand();
    const member = await createMember(brand.id);
    const bank = await createBank();
    const authHeader = authHeaderFor(member.id, UserRole.BRAND_OWNER);
    const first = await addAccount(member.id, authHeader, bank.id, "1111111111");
    const second = await addAccount(member.id, authHeader, bank.id, "2222222222");
    vi.spyOn(brandActivityRepository, "insert").mockRejectedValue(new Error("log unavailable"));

    const addFailure = await addAccount(member.id, authHeader, bank.id, "3333333333");
    const defaultFailure = await makeDefault(
      member.id,
      authHeader,
      second.body.data.bankAccount.id,
    );

    expect(addFailure.status).toBe(HTTP_STATUS.INTERNAL_SERVER_ERROR);
    expect(defaultFailure.status).toBe(HTTP_STATUS.INTERNAL_SERVER_ERROR);
    const accounts = await prisma.brandBankAccount.findMany({ where: { brandId: brand.id } });
    expect(accounts).toHaveLength(2);
    expect(accounts.find(({ isDefault }) => isDefault)?.id).toBe(first.body.data.bankAccount.id);
  });
});

describe("POST /api/brand-bank-accounts/confirmation-code", () => {
  const askForCode = (userId: string) =>
    request(testApp)
      .post("/api/brand-bank-accounts/confirmation-code")
      .set("Authorization", authHeaderFor(userId, UserRole.BRAND_OWNER));

  it("emails a six-digit code to the owner's own account email", async () => {
    const brand = await createBrand();
    const owner = await createMember(brand.id);
    await redis.flushdb();

    const response = await askForCode(owner.id);

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect(sendEmailMock.mock.calls[0]?.[0]).toMatchObject({
      to: owner.email,
      subject: "Your Outfiqe bank details code",
    });
    expect(sendEmailMock.mock.calls[0]?.[0].body).toMatch(/\b\d{6}\b/);
  });

  it("lets the emailed code add an account", async () => {
    const brand = await createBrand();
    const owner = await createMember(brand.id);
    const bank = await createBank();
    await redis.flushdb();

    await askForCode(owner.id);
    const emailedCode = /\b(\d{6})\b/.exec(sendEmailMock.mock.lastCall?.[0].body ?? "")?.[1];
    const created = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(owner.id, UserRole.BRAND_OWNER))
      .send(await validBody(bank.id, { code: emailedCode ?? "" }));

    expect(created.status).toBe(HTTP_STATUS.CREATED);
    expect(await redis.get(redisKeys.emailedCode(BANK_DETAILS_PURPOSE, owner.id))).toBeNull();
  });

  it("makes the owner wait before asking for another code", async () => {
    const brand = await createBrand();
    const owner = await createMember(brand.id);
    await redis.flushdb();

    await askForCode(owner.id);
    const second = await askForCode(owner.id);

    expect(second.status).toBe(HTTP_STATUS.TOO_MANY_REQUESTS);
    expect(second.body.code).toBe("BANK_DETAILS_CODE_COOLDOWN");
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
  });

  it("refuses staff and strangers and sends nothing", async () => {
    const brand = await createBrand();
    const staff = await createMember(brand.id, BrandRole.STAFF);
    const outsider = await createUser();
    await redis.flushdb();

    const staffResponse = await askForCode(staff.id);
    const outsiderResponse = await askForCode(outsider.id);

    expect(staffResponse.status).toBe(HTTP_STATUS.FORBIDDEN);
    expect(outsiderResponse.status).toBe(HTTP_STATUS.NOT_FOUND);
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it("withdraws the code and reports failure when the email cannot be delivered", async () => {
    const brand = await createBrand();
    const owner = await createMember(brand.id);
    await redis.flushdb();
    sendEmailMock.mockResolvedValue(false);

    const response = await askForCode(owner.id);

    expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
    expect(response.body.code).toBe("BANK_DETAILS_CODE_UNAVAILABLE");
    expect(await redis.get(redisKeys.emailedCode(BANK_DETAILS_PURPOSE, owner.id))).toBeNull();
  });
});

describe("the bank details confirmation code", () => {
  const setUpOwnerWithTwoAccounts = async () => {
    const brand = await createBrand();
    const owner = await createMember(brand.id);
    const bank = await createBank();
    const authHeader = authHeaderFor(owner.id, UserRole.BRAND_OWNER);
    const first = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeader)
      .send(await validBody(bank.id));
    await seedEmailedCode(BANK_DETAILS_PURPOSE, owner.id);
    const second = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeader)
      .send(
        await validBody(bank.id, {
          accountNumber: "2222222222",
          confirmAccountNumber: "2222222222",
        }),
      );
    await seedEmailedCode(BANK_DETAILS_PURPOSE, owner.id);
    return { brand, owner, bank, authHeader, first, second };
  };

  it("is required to add an account", async () => {
    const brand = await createBrand();
    const owner = await createMember(brand.id);
    const bank = await createBank();

    const response = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(owner.id, UserRole.BRAND_OWNER))
      .send({ ...(await validBody(bank.id)), code: undefined });

    expect(response.status).toBe(VALIDATION_ERROR_STATUS);
    expect(await prisma.brandBankAccount.count({ where: { brandId: brand.id } })).toBe(0);
  });

  it("is required to make an account the default", async () => {
    const { brand, authHeader, first, second } = await setUpOwnerWithTwoAccounts();

    const response = await request(testApp)
      .patch(`/api/brand-bank-accounts/${second.body.data.bankAccount.id}/default`)
      .set("Authorization", authHeader)
      .send({});

    expect(response.status).toBe(VALIDATION_ERROR_STATUS);
    const defaults = await prisma.brandBankAccount.findMany({
      where: { brandId: brand.id, isDefault: true },
    });
    expect(defaults.map(({ id }) => id)).toEqual([first.body.data.bankAccount.id]);
  });

  it("rejects a wrong code when adding an account and saves nothing", async () => {
    const brand = await createBrand();
    const owner = await createMember(brand.id);
    const bank = await createBank();

    const response = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(owner.id, UserRole.BRAND_OWNER))
      .send(await validBody(bank.id, { code: WRONG_CODE }));

    expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(response.body.code).toBe("BANK_DETAILS_CODE_INVALID");
    expect(await prisma.brandBankAccount.count({ where: { brandId: brand.id } })).toBe(0);
    expect(
      await prisma.brandActivityLog.count({
        where: { brandId: brand.id, action: BrandActivityAction.BANK_ACCOUNT_ADDED },
      }),
    ).toBe(0);
  });

  it("rejects a wrong or expired code when changing the default and changes nothing", async () => {
    const { brand, owner, authHeader, first, second } = await setUpOwnerWithTwoAccounts();
    const makeDefaultWith = (code: string) =>
      request(testApp)
        .patch(`/api/brand-bank-accounts/${second.body.data.bankAccount.id}/default`)
        .set("Authorization", authHeader)
        .send({ code });

    const wrong = await makeDefaultWith(WRONG_CODE);
    await redis.del(redisKeys.emailedCode(BANK_DETAILS_PURPOSE, owner.id));
    const expired = await makeDefaultWith(TEST_EMAILED_CODE);

    expect(wrong.body.code).toBe("BANK_DETAILS_CODE_INVALID");
    expect(expired.body.code).toBe("BANK_DETAILS_CODE_INVALID");
    const defaults = await prisma.brandBankAccount.findMany({
      where: { brandId: brand.id, isDefault: true },
    });
    expect(defaults.map(({ id }) => id)).toEqual([first.body.data.bankAccount.id]);
  });

  it("cannot be used twice", async () => {
    const brand = await createBrand();
    const owner = await createMember(brand.id);
    const bank = await createBank();
    const authHeader = authHeaderFor(owner.id, UserRole.BRAND_OWNER);

    const first = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeader)
      .send(await validBody(bank.id));
    const reused = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeader)
      .send(
        await validBody(bank.id, {
          accountNumber: "9999999999",
          confirmAccountNumber: "9999999999",
        }),
      );

    expect(first.status).toBe(HTTP_STATUS.CREATED);
    expect(reused.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(await prisma.brandBankAccount.count({ where: { brandId: brand.id } })).toBe(1);
  });

  it("locks after five wrong attempts, even if the right code follows", async () => {
    const brand = await createBrand();
    const owner = await createMember(brand.id);
    const bank = await createBank();
    const submitCode = async (code: string) =>
      request(testApp)
        .post("/api/brand-bank-accounts")
        .set("Authorization", authHeaderFor(owner.id, UserRole.BRAND_OWNER))
        .send(await validBody(bank.id, { code }));

    for (let attempt = 1; attempt < EMAILED_CODE_MAX_ATTEMPTS; attempt += 1) {
      expect((await submitCode(WRONG_CODE)).body.code).toBe("BANK_DETAILS_CODE_INVALID");
    }
    const burning = await submitCode(WRONG_CODE);
    const afterBurn = await submitCode(TEST_EMAILED_CODE);

    expect(burning.body.code).toBe("BANK_DETAILS_CODE_TOO_MANY_ATTEMPTS");
    expect(afterBurn.status).toBe(HTTP_STATUS.TOO_MANY_REQUESTS);
    expect(await prisma.brandBankAccount.count({ where: { brandId: brand.id } })).toBe(0);
  });

  it("is bound to the purpose, so a closure code does not unlock bank changes", async () => {
    const brand = await createBrand();
    const owner = await createMember(brand.id);
    const bank = await createBank();
    await redis.flushdb();
    await seedEmailedCode(EmailedCodePurpose.ACCOUNT_CLOSURE, owner.id);

    const response = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(owner.id, UserRole.BRAND_OWNER))
      .send(await validBody(bank.id));

    expect(response.body.code).toBe("BANK_DETAILS_CODE_INVALID");
    expect(await prisma.brandBankAccount.count({ where: { brandId: brand.id } })).toBe(0);
  });

  it("is bound to the user, so another user's code does not unlock the owner's brand", async () => {
    const brand = await createBrand();
    const owner = await createMember(brand.id);
    const bank = await createBank();
    await redis.flushdb();
    const otherUser = await createUser();
    await seedEmailedCode(BANK_DETAILS_PURPOSE, otherUser.id);

    const response = await request(testApp)
      .post("/api/brand-bank-accounts")
      .set("Authorization", authHeaderFor(owner.id, UserRole.BRAND_OWNER))
      .send(await validBody(bank.id));

    expect(response.body.code).toBe("BANK_DETAILS_CODE_INVALID");
    expect(await prisma.brandBankAccount.count({ where: { brandId: brand.id } })).toBe(0);
  });
});
