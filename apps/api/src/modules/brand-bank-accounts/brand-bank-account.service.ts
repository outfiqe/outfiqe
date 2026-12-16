import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { BrandActivityAction } from "#generated/prisma/enums.js";
import {
  decryptAccountNumber,
  encryptAccountNumber,
  lastFourDigits,
} from "#lib/account-number-encryption.utils.js";
import type { ListAdminBankAccountsQuery } from "#lib/bank-account-body.schemas.js";
import { isNameMismatch } from "#lib/name-mismatch.utils.js";
import { buildCursorPage } from "#lib/pagination.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { authErrors } from "#modules/auth/auth.errors.js";
import { bankQrVerificationService } from "#modules/bank-qr-verification/bank-qr-verification.service.js";
import { toBankAccountQrCheckFields } from "#modules/bank-qr-verification/bank-qr-verification.utils.js";
import { BRAND_ACTIVITY_TARGET_TYPE } from "#modules/brand-activity/brand-activity.constants.js";
import { brandActivityRepository } from "#modules/brand-activity/brand-activity.repository.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";
import { toAddedField } from "#modules/brand-activity/brand-activity.utils.js";
import { brandRepository } from "#modules/brands/brand.repository.js";
import { nepalBankService } from "#modules/nepal-banks/nepal-bank.service.js";
import { userRepository } from "#modules/users/user.repository.js";

import { bankDetailsCodeStore } from "./brand-bank-account.code.js";
import { sendBankDetailsCodeEmail } from "./brand-bank-account.emails.js";
import { brandBankAccountErrors } from "./brand-bank-account.errors.js";
import { brandBankAccountRepository } from "./brand-bank-account.repository.js";
import type { CreateBrandBankAccountBody } from "./brand-bank-account.schemas.js";
import type {
  AdminBrandBankAccountView,
  CreateBrandBankAccountResult,
  PublicBrandBankAccount,
  RevealedBrandBankAccount,
} from "./brand-bank-account.types.js";
import {
  toAdminBrandBankAccountView,
  toPublicBrandBankAccount,
} from "./brand-bank-account.utils.js";

export const brandBankAccountService = {
  async sendConfirmationCode(userId: string): Promise<void> {
    const owner = await userRepository.findById(userId);
    if (!owner) throw authErrors.invalidToken();

    const code = await bankDetailsCodeStore.issue(userId);
    try {
      await sendBankDetailsCodeEmail(owner.email, code);
    } catch (error) {
      await bankDetailsCodeStore.withdrawIssued(userId);
      throw error;
    }
  },

  async create(
    brandId: string,
    actor: BrandActor,
    { code, ...body }: CreateBrandBankAccountBody,
  ): Promise<CreateBrandBankAccountResult> {
    await bankDetailsCodeStore.assertValid(actor.userId, code);

    const bank = await nepalBankService.requireActiveBank(body.bankId);

    const brand = await brandRepository.findById(brandId);
    if (!brand) throw new AppError("NOT_FOUND", "Brand not found.", HTTP_STATUS.NOT_FOUND);

    const qrCheck = await bankQrVerificationService.checkQrForNewBankAccount(body.qrCodeImageUrl, {
      accountName: body.accountName,
      accountNumber: body.accountNumber,
      bankCode: bank.code,
      bankSwiftCode: bank.swiftCode,
    });

    const bankAccount = await prisma.$transaction(async (tx) => {
      const existingCount = await brandBankAccountRepository.countForBrand(brandId, tx);
      const isDefault = existingCount === 0;
      const created = await brandBankAccountRepository.create(
        {
          brandId,
          bankId: body.bankId,
          accountName: body.accountName,
          accountNumberCiphertext: encryptAccountNumber(body.accountNumber),
          accountNumberLast4: lastFourDigits(body.accountNumber),
          branchName: body.branchName,
          qrCodeImageUrl: body.qrCodeImageUrl,
          isDefault,
          ...toBankAccountQrCheckFields(qrCheck, new Date()),
        },
        tx,
      );
      await brandActivityRepository.insert(tx, {
        brandId,
        actor,
        action: BrandActivityAction.BANK_ACCOUNT_ADDED,
        target: { type: BRAND_ACTIVITY_TARGET_TYPE.BANK_ACCOUNT, id: created.id },
        changes: {
          bankName: toAddedField(created.bankName),
          accountName: toAddedField(created.accountName),
          accountNumberLast4: toAddedField(created.accountNumberLast4),
          isDefault: toAddedField(isDefault),
        },
      });
      return created;
    });

    await bankDetailsCodeStore.discardUsed(actor.userId);

    return {
      bankAccount: toPublicBrandBankAccount(bankAccount),
      nameMismatch: isNameMismatch(body.accountName, brand.contactName),
    };
  },

  async listForBrand(brandId: string): Promise<PublicBrandBankAccount[]> {
    const bankAccounts = await brandBankAccountRepository.listForBrand(brandId);
    return bankAccounts.map(toPublicBrandBankAccount);
  },

  async setDefault(brandId: string, actor: BrandActor, id: string, code: string): Promise<void> {
    await bankDetailsCodeStore.assertValid(actor.userId, code);

    await prisma.$transaction(async (tx) => {
      const updated = await brandBankAccountRepository.setDefault(tx, brandId, id);
      if (!updated) {
        throw brandBankAccountErrors.notFound();
      }
      await brandActivityRepository.insert(tx, {
        brandId,
        actor,
        action: BrandActivityAction.BANK_ACCOUNT_MADE_DEFAULT,
        target: { type: BRAND_ACTIVITY_TARGET_TYPE.BANK_ACCOUNT, id },
        changes: {
          bankName: toAddedField(updated.bankName),
          accountNumberLast4: toAddedField(updated.accountNumberLast4),
          isDefault: { from: updated.wasDefault, to: true },
        },
      });
    });

    await bankDetailsCodeStore.discardUsed(actor.userId);
  },

  async verify(id: string, adminId: string): Promise<void> {
    const account = await brandBankAccountRepository.findById(id);
    if (!account) throw brandBankAccountErrors.notFound();
    await brandBankAccountRepository.verify(id, adminId);
  },

  async reveal(id: string, adminId: string): Promise<RevealedBrandBankAccount> {
    const account = await brandBankAccountRepository.findById(id);
    if (!account) throw brandBankAccountErrors.notFound();

    await brandBankAccountRepository.createAccessLog(id, adminId);
    return { accountNumber: decryptAccountNumber(account.accountNumberCiphertext) };
  },

  async listAllAdmin(
    query: ListAdminBankAccountsQuery,
  ): Promise<{ items: AdminBrandBankAccountView[]; nextCursor: string | null }> {
    const rows = await brandBankAccountRepository.listAllAdmin(query);
    const { items: pagedRows, nextCursor } = buildCursorPage(rows, query.limit, (row) => row.id);

    return { items: pagedRows.map(toAdminBrandBankAccountView), nextCursor };
  },
};
