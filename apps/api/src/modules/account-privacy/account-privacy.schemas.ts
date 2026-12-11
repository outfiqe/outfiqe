import { z } from "zod";

import { AccountClosureStatus } from "#generated/prisma/enums.js";
import {
  accountNumbersMatch,
  bankAccountFieldsSchema,
  CONFIRM_ACCOUNT_NUMBER_ISSUE,
} from "#lib/bank-account-body.schemas.js";

import {
  CLOSURE_NOTE_MAX_LENGTH,
  CLOSURE_PASSWORD_MAX_LENGTH,
  CLOSURE_PAYOUT_LINK_REVOKE_REASON_MAX_LENGTH,
  CLOSURE_PAYOUT_LINK_TOKEN_MAX_LENGTH,
  CLOSURE_REASON_MAX_LENGTH,
  DEFAULT_CLOSURE_PAGE_SIZE,
  MAX_CLOSURE_PAGE_SIZE,
  REOPEN_TOKEN_MAX_LENGTH,
} from "./account-privacy.constants.js";

const noteSchema = z.string().trim().min(1).max(CLOSURE_NOTE_MAX_LENGTH);

export const createClosureRequestSchema = z.object({
  reason: z.string().trim().min(1).max(CLOSURE_REASON_MAX_LENGTH).optional(),
  password: z.string().min(1).max(CLOSURE_PASSWORD_MAX_LENGTH).optional(),
  payoutBankAccountId: z.uuid().optional(),
});

export const reopenAccountSchema = z.object({
  token: z.string().min(1).max(REOPEN_TOKEN_MAX_LENGTH),
});

export const listClosureRequestsQuerySchema = z.object({
  status: z.enum(AccountClosureStatus).optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_CLOSURE_PAGE_SIZE)
    .default(DEFAULT_CLOSURE_PAGE_SIZE),
});

export const closurePayoutLinkTokenSchema = z.object({
  token: z.string().min(1).max(CLOSURE_PAYOUT_LINK_TOKEN_MAX_LENGTH),
});

export const submitClosurePayoutDetailsSchema = bankAccountFieldsSchema
  .omit({ qrCodeImageUrl: true })
  .extend(closurePayoutLinkTokenSchema.shape)
  .refine(accountNumbersMatch, CONFIRM_ACCOUNT_NUMBER_ISSUE);

export const revokeClosurePayoutLinkSchema = z.object({
  reason: z.string().trim().min(1).max(CLOSURE_PAYOUT_LINK_REVOKE_REASON_MAX_LENGTH),
});

export const closureRequestIdParamSchema = z.object({ requestId: z.uuid() });

export const identityRecordParamSchema = z.object({ userId: z.uuid() });

export const completeClosureRequestSchema = z.object({ note: noteSchema });

export const cancelClosureRequestSchema = z.object({ note: noteSchema.optional() });

export type CreateClosureRequestBody = z.infer<typeof createClosureRequestSchema>;
export type ReopenAccountBody = z.infer<typeof reopenAccountSchema>;
export type ListClosureRequestsQuery = z.infer<typeof listClosureRequestsQuerySchema>;
export type ClosureRequestIdParam = z.infer<typeof closureRequestIdParamSchema>;
export type IdentityRecordParam = z.infer<typeof identityRecordParamSchema>;
export type CompleteClosureRequestBody = z.infer<typeof completeClosureRequestSchema>;
export type CancelClosureRequestBody = z.infer<typeof cancelClosureRequestSchema>;
export type ClosurePayoutLinkTokenBody = z.infer<typeof closurePayoutLinkTokenSchema>;
export type SubmitClosurePayoutDetailsBody = z.infer<typeof submitClosurePayoutDetailsSchema>;
export type RevokeClosurePayoutLinkBody = z.infer<typeof revokeClosurePayoutLinkSchema>;
