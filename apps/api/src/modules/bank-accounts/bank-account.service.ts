import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  decryptAccountNumber,
  encryptAccountNumber,
  lastFourDigits,
} from "#lib/account-number-encryption.utils.js";
import type {
  BankAccountBody,
  ListAdminBankAccountsQuery,
} from "#lib/bank-account-body.schemas.js";
import { isNameMismatch } from "#lib/name-mismatch.utils.js";
import { buildCursorPage } from "#lib/pagination.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { accountClosureRepository } from "#modules/account-privacy/account-closure.repository.js";
import { bankQrVerificationService } from "#modules/bank-qr-verification/bank-qr-verification.service.js";
import { toBankAccountQrCheckFields } from "#modules/bank-qr-verification/bank-qr-verification.utils.js";
import { nepalBankService } from "#modules/nepal-banks/nepal-bank.service.js";
import { userRepository } from "#modules/users/user.repository.js";

import { bankAccountErrors } from "./bank-account.errors.js";
import { bankAccountRepository } from "./bank-account.repository.js";
import type {
  AdminBankAccountView,
  CreateBankAccountResult,
  PublicBankAccount,
  RevealedBankAccount,
} from "./bank-account.types.js";
import { toAdminBankAccountView, toPublicBankAccount } from "./bank-account.utils.js";

export const bankAccountService = {
  async create(userId: string, body: BankAccountBody): Promise<CreateBankAccountResult> {
    const bank = await nepalBankService.requireActiveBank(body.bankId);

    const user = await userRepository.findById(userId);
    if (!user) throw new AppError("NOT_FOUND", "Account not found.", HTTP_STATUS.NOT_FOUND);

    const qrCheck = await bankQrVerificationService.checkQrForNewBankAccount(body.qrCodeImageUrl, {
      accountName: body.accountName,
      accountNumber: body.accountNumber,
      bankCode: bank.code,
      bankSwiftCode: bank.swiftCode,
    });

    const bankAccount = await prisma.$transaction(async (tx) => {
      const existingCount = await bankAccountRepository.countForUser(userId, tx);
      return bankAccountRepository.create(
        {
          userId,
          bankId: body.bankId,
          accountName: body.accountName,
          accountNumberCiphertext: encryptAccountNumber(body.accountNumber),
          accountNumberLast4: lastFourDigits(body.accountNumber),
          branchName: body.branchName,
          qrCodeImageUrl: body.qrCodeImageUrl,
          isDefault: existingCount === 0,
          ...toBankAccountQrCheckFields(qrCheck, new Date()),
        },
        tx,
      );
    });

    return {
      bankAccount: toPublicBankAccount(bankAccount),
      nameMismatch: isNameMismatch(body.accountName, user.name),
    };
  },

  async listForUser(userId: string): Promise<PublicBankAccount[]> {
    const bankAccounts = await bankAccountRepository.listForUser(userId);
    return bankAccounts.map(toPublicBankAccount);
  },

  async setDefault(userId: string, id: string): Promise<void> {
    const updated = await bankAccountRepository.setDefault(userId, id);
    if (!updated) {
      throw bankAccountErrors.notFound();
    }
  },

  async verify(id: string, adminId: string): Promise<void> {
    const account = await bankAccountRepository.findById(id);
    if (!account) throw bankAccountErrors.notFound();
    await prisma.$transaction(async (tx) => {
      const isNewlyVerified = await bankAccountRepository.verify(id, adminId, tx);
      if (isNewlyVerified)
        await accountClosureRepository.clearPayoutBlockForVerifiedAccount(id, tx);
    });
  },

  async reveal(id: string, adminId: string): Promise<RevealedBankAccount> {
    const account = await bankAccountRepository.findById(id);
    if (!account) throw bankAccountErrors.notFound();

    await bankAccountRepository.createAccessLog(id, adminId);
    return { accountNumber: decryptAccountNumber(account.accountNumberCiphertext) };
  },

  async listAllAdmin(
    query: ListAdminBankAccountsQuery,
  ): Promise<{ items: AdminBankAccountView[]; nextCursor: string | null }> {
    const rows = await bankAccountRepository.listAllAdmin(query);
    const { items: pagedRows, nextCursor } = buildCursorPage(rows, query.limit, (row) => row.id);

    return { items: pagedRows.map(toAdminBankAccountView), nextCursor };
  },
};
