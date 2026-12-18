import { prisma } from "#db/prisma.js";
import { BankAccountVerificationMethod } from "#generated/prisma/enums.js";
import type { DbClient } from "#types/db.types.js";

import type {
  BrandBankAccountRecord,
  BrandBankAccountWithBankName,
  CreateBrandBankAccountRepositoryInput,
} from "./brand-bank-account.types.js";

const withBankName = { bank: { select: { name: true } } };

const flattenBankName = <T extends { bank: { name: string } }>({
  bank,
  ...record
}: T): Omit<T, "bank"> & { bankName: string } => ({ ...record, bankName: bank.name });

export const brandBankAccountRepository = {
  async countForBrand(brandId: string, client: DbClient = prisma): Promise<number> {
    return client.brandBankAccount.count({ where: { brandId } });
  },

  async create(
    input: CreateBrandBankAccountRepositoryInput,
    client: DbClient = prisma,
  ): Promise<BrandBankAccountWithBankName> {
    const record = await client.brandBankAccount.create({
      data: {
        brandId: input.brandId,
        bankId: input.bankId,
        accountName: input.accountName,
        accountNumberCiphertext: input.accountNumberCiphertext,
        accountNumberLast4: input.accountNumberLast4,
        branchName: input.branchName,
        qrCodeImageUrl: input.qrCodeImageUrl,
        isDefault: input.isDefault,
        isVerified: input.isVerified,
        verifiedAt: input.verifiedAt,
        verificationMethod: input.verificationMethod,
        qrCheckStatus: input.qrCheckStatus,
        qrCheckReason: input.qrCheckReason,
        qrCheckedAt: input.qrCheckedAt,
      },
      include: withBankName,
    });
    return flattenBankName(record);
  },

  async listForBrand(brandId: string): Promise<BrandBankAccountWithBankName[]> {
    const rows = await prisma.brandBankAccount.findMany({
      where: { brandId },
      include: withBankName,
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    });
    return rows.map(flattenBankName);
  },

  async listAllAdmin(params: { verified?: boolean; cursor?: string; limit: number }) {
    const rows = await prisma.brandBankAccount.findMany({
      where: params.verified === undefined ? undefined : { isVerified: params.verified },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: params.limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
      include: { ...withBankName, brand: { select: { name: true } } },
    });
    return rows.map(({ bank, brand, ...record }) => ({
      ...record,
      bankName: bank.name,
      ownerName: brand.name,
    }));
  },

  async findById(id: string): Promise<BrandBankAccountRecord | null> {
    return prisma.brandBankAccount.findUnique({ where: { id } });
  },

  async setDefault(
    client: DbClient,
    brandId: string,
    id: string,
  ): Promise<{ bankName: string; accountNumberLast4: string; wasDefault: boolean } | null> {
    const owned = await client.brandBankAccount.findFirst({
      where: { id, brandId },
      select: { accountNumberLast4: true, isDefault: true, bank: { select: { name: true } } },
    });
    if (!owned) return null;

    await client.brandBankAccount.updateMany({
      where: { brandId, isDefault: true },
      data: { isDefault: false },
    });
    await client.brandBankAccount.update({ where: { id }, data: { isDefault: true } });
    return {
      bankName: owned.bank.name,
      accountNumberLast4: owned.accountNumberLast4,
      wasDefault: owned.isDefault,
    };
  },

  async verify(id: string, adminId: string): Promise<boolean> {
    const result = await prisma.brandBankAccount.updateMany({
      where: { id, isVerified: false },
      data: {
        isVerified: true,
        verifiedAt: new Date(),
        verifiedById: adminId,
        verificationMethod: BankAccountVerificationMethod.MANUAL,
      },
    });
    return result.count > 0;
  },

  async createAccessLog(brandBankAccountId: string, adminId: string): Promise<void> {
    await prisma.brandBankAccountAccessLog.create({ data: { brandBankAccountId, adminId } });
  },

  async stampFirstPayoutCrossCheck(
    id: string,
    adminId: string,
    client: DbClient = prisma,
  ): Promise<void> {
    await client.brandBankAccount.update({
      where: { id },
      data: { firstPayoutCrossCheckedAt: new Date(), firstPayoutCrossCheckedById: adminId },
    });
  },
};
