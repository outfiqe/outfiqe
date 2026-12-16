import type { Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import type {
  BankAccountIdParam,
  ListAdminBankAccountsQuery,
} from "#lib/bank-account-body.schemas.js";
import { requireBrandOwnership } from "#lib/brand-guard.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";
import { buildBrandActor } from "#modules/brand-activity/brand-activity.utils.js";

import type {
  CreateBrandBankAccountBody,
  SetDefaultBrandBankAccountBody,
} from "./brand-bank-account.schemas.js";
import { brandBankAccountService } from "./brand-bank-account.service.js";

export const brandBankAccountController = {
  async sendConfirmationCode(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    await requireBrandOwnership(userId);
    await brandBankAccountService.sendConfirmationCode(userId);
    sendSuccess(res, null, "We've emailed you a code.");
  },

  async create(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const brandId = await requireBrandOwnership(actor.userId);
    const body = validated.body<CreateBrandBankAccountBody>(res);
    const result = await brandBankAccountService.create(brandId, actor, body);
    sendSuccess(res, result, "Bank account added.", HTTP_STATUS.CREATED);
  },

  async list(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const brandId = await requireBrandOwnership(userId);
    const bankAccounts = await brandBankAccountService.listForBrand(brandId);
    sendSuccess(res, bankAccounts, "Bank accounts.");
  },

  async setDefault(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const brandId = await requireBrandOwnership(actor.userId);
    const { id } = validated.params<BankAccountIdParam>(res);
    const { code } = validated.body<SetDefaultBrandBankAccountBody>(res);
    await brandBankAccountService.setDefault(brandId, actor, id, code);
    sendSuccess(res, null, "Default bank account updated.");
  },

  async verify(_req: Request, res: Response) {
    const { userId: adminId } = requireAuthPrincipal(res);
    const { id } = validated.params<BankAccountIdParam>(res);
    await brandBankAccountService.verify(id, adminId);
    sendSuccess(res, null, "Bank account verified.");
  },

  async reveal(_req: Request, res: Response) {
    const { userId: adminId } = requireAuthPrincipal(res);
    const { id } = validated.params<BankAccountIdParam>(res);
    const revealed = await brandBankAccountService.reveal(id, adminId);
    sendSuccess(res, revealed, "Bank account number revealed.");
  },

  async listAllAdmin(_req: Request, res: Response) {
    const query = validated.query<ListAdminBankAccountsQuery>(res);
    const page = await brandBankAccountService.listAllAdmin(query);
    sendSuccess(res, page, "Bank accounts.");
  },
};
