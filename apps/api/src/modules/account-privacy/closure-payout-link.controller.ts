import type { Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { validated } from "#middlewares/validate.js";

import type {
  ClosurePayoutLinkTokenBody,
  SubmitClosurePayoutDetailsBody,
} from "./account-privacy.schemas.js";
import {
  submitClosurePayoutDetails,
  verifyClosurePayoutDetailLink,
} from "./closure-payout-link.service.js";

export const closurePayoutLinkController = {
  async verify(req: Request, res: Response) {
    const { token } = validated.body<ClosurePayoutLinkTokenBody>(res);
    await verifyClosurePayoutDetailLink(token, req.ip ?? null);
    sendSuccess(res, { valid: true }, "This link is valid.");
  },

  async submitDetails(req: Request, res: Response) {
    const body = validated.body<SubmitClosurePayoutDetailsBody>(res);
    await submitClosurePayoutDetails(body, req.ip ?? null);
    sendSuccess(res, null, "Bank details received.", HTTP_STATUS.CREATED);
  },
};
