import { prisma } from "#db/prisma.js";
import { BankAccountVerificationMethod } from "#generated/prisma/enums.js";
import type { DbClient } from "#types/db.types.js";

import type {
  BankAccountRecord,
  BankAccountWithBankName,
  CreateBankAccountRepositoryInput,
} from "./bank-account.types.js";

const DEFAULT_NOT_CHANGED = false;
const DEFAULT_CHANGED = true;

const withBankName = { bank: { select: { name: true } } };

const flattenBankName = <T extends { bank: { name: string } }>({
  bank,
  ...record
}: T): Omit<T, "bank"> & { bankName: string } => ({ ...record, bankName: bank.name });

export const bankAccountRepository = {
  async countForUser(userId: string, client: DbClient = prisma): Promise<number> {
    return client.bankAccount.count({ where: { userId } });
  },

  async create(
    input: CreateBankAccountRepositoryInput,
    client: DbClient = prisma,
  ): Promise<BankAccountWithBankName> {
    const record = await client.bankAccount.create({
      data: {
        userId: input.userId,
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

  async listForUser(userId: string): Promise<BankAccountWithBankName[]> {
    const rows = await prisma.bankAccount.findMany({
      where: { userId },
      include: withBankName,
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    });
    return rows.map(flattenBankName);
  },

  async listAllAdmin(params: { verified?: boolean; cursor?: string; limit: number }) {
    const rows = await prisma.bankAccount.findMany({
      where: params.verified === undefined ? undefined : { isVerified: params.verified },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: params.limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
      include: { ...withBankName, user: { select: { name: true } } },
    });
    return rows.map(({ bank, user, ...record }) => ({
      ...record,
      bankName: bank.name,
      ownerName: user.name,
    }));
  },

  findPayoutAccountForUser(userId: string, client: DbClient = prisma) {
    return client.bankAccount.findFirst({
      where: { userId, isVerified: true },
      orderBy: [
        { isDefault: "desc" },
        { verifiedAt: { sort: "desc", nulls: "last" } },
        { createdAt: "desc" },
      ],
      select: { id: true },
    });
  },

  async findById(id: string): Promise<BankAccountRecord | null> {
    return prisma.bankAccount.findUnique({ where: { id } });
  },

  async setDefault(userId: string, id: string): Promise<boolean> {
    return prisma.$transaction(async (tx) => {
      const owned = await tx.bankAccount.findFirst({ where: { id, userId }, select: { id: true } });
      if (!owned) return DEFAULT_NOT_CHANGED;

      await tx.bankAccount.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
      await tx.bankAccount.update({ where: { id }, data: { isDefault: true } });
      return DEFAULT_CHANGED;
    });
  },

  async verify(id: string, adminId: string, client: DbClient = prisma): Promise<boolean> {
    const result = await client.bankAccount.updateMany({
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

  async createAccessLog(bankAccountId: string, adminId: string): Promise<void> {
    await prisma.bankAccountAccessLog.create({ data: { bankAccountId, adminId } });
  },

  async stampFirstPayoutCrossCheck(
    id: string,
    adminId: string,
    client: DbClient = prisma,
  ): Promise<void> {
    await client.bankAccount.update({
      where: { id },
      data: { firstPayoutCrossCheckedAt: new Date(), firstPayoutCrossCheckedById: adminId },
    });
  },
};
