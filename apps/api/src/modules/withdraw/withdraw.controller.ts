import type { Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";
import { buildBrandActor } from "#modules/brand-activity/brand-activity.utils.js";

import type {
  ApproveWithdrawRequestBody,
  CountAdminWithdrawRequestsQuery,
  CreateWithdrawRequestBody,
  ListAdminWithdrawRequestsQuery,
  ListWithdrawRequestsQuery,
  MarkWithdrawRequestPaidBody,
  OwnerTypeQuery,
  RejectWithdrawRequestBody,
  UpdateWithdrawPolicyBody,
  WithdrawRequestIdParam,
} from "./withdraw.schemas.js";
import { withdrawService } from "./withdraw.service.js";

export const withdrawController = {
  async getPolicy(_req: Request, res: Response) {
    const { ownerType } = validated.query<OwnerTypeQuery>(res);
    const policy = await withdrawService.getPolicy(ownerType);
    sendSuccess(res, policy, "Withdraw policy.");
  },

  async getEligibility(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { ownerType } = validated.query<OwnerTypeQuery>(res);
    const eligibility = await withdrawService.getEligibility(actor, ownerType);
    sendSuccess(res, eligibility, "Withdraw eligibility.");
  },

  async createRequest(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const body = validated.body<CreateWithdrawRequestBody>(res);
    const request = await withdrawService.createRequest(actor, body);
    sendSuccess(res, request, "Withdrawal request submitted.", HTTP_STATUS.CREATED);
  },

  async listMine(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const query = validated.query<ListWithdrawRequestsQuery>(res);
    const page = await withdrawService.listMine(actor, query);
    sendSuccess(res, page, "Withdrawal requests.");
  },

  async listAllAdmin(_req: Request, res: Response) {
    const query = validated.query<ListAdminWithdrawRequestsQuery>(res);
    const page = await withdrawService.listAllAdmin(query);
    sendSuccess(res, page, "Withdrawal requests.");
  },

  async countAllAdmin(_req: Request, res: Response) {
    const query = validated.query<CountAdminWithdrawRequestsQuery>(res);
    const counts = await withdrawService.countAllAdmin(query);
    sendSuccess(res, counts, "Withdrawal request counts.");
  },

  async approve(_req: Request, res: Response) {
    const { userId: adminId } = requireAuthPrincipal(res);
    const { id } = validated.params<WithdrawRequestIdParam>(res);
    const body = validated.body<ApproveWithdrawRequestBody>(res);
    await withdrawService.approve(id, adminId, body);
    sendSuccess(res, null, "Withdrawal request approved.");
  },

  async reject(_req: Request, res: Response) {
    const { userId: adminId } = requireAuthPrincipal(res);
    const { id } = validated.params<WithdrawRequestIdParam>(res);
    const { reason } = validated.body<RejectWithdrawRequestBody>(res);
    await withdrawService.reject(id, adminId, reason);
    sendSuccess(res, null, "Withdrawal request rejected.");
  },

  async markPaid(_req: Request, res: Response) {
    const { userId: adminId } = requireAuthPrincipal(res);
    const { id } = validated.params<WithdrawRequestIdParam>(res);
    const { referenceNote } = validated.body<MarkWithdrawRequestPaidBody>(res);
    await withdrawService.markPaid(id, adminId, referenceNote);
    sendSuccess(res, null, "Withdrawal request marked paid.");
  },

  async updatePolicy(_req: Request, res: Response) {
    const { userId: adminId } = requireAuthPrincipal(res);
    const body = validated.body<UpdateWithdrawPolicyBody>(res);
    const policy = await withdrawService.updatePolicy(body, adminId);
    sendSuccess(res, policy, "Withdraw policy updated.");
  },
};
