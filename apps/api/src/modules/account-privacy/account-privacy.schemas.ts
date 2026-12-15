import { z } from "zod";

import { AccountClosureStatus } from "#generated/prisma/enums.js";

import {
  CLOSURE_CODE_LENGTH,
  CLOSURE_NOTE_MAX_LENGTH,
  CLOSURE_PASSWORD_MAX_LENGTH,
  CLOSURE_REASON_MAX_LENGTH,
  DEFAULT_CLOSURE_PAGE_SIZE,
  MAX_CLOSURE_PAGE_SIZE,
  REOPEN_TOKEN_MAX_LENGTH,
} from "./account-privacy.constants.js";

const noteSchema = z.string().trim().min(1).max(CLOSURE_NOTE_MAX_LENGTH);

const closureCodeSchema = z.string().regex(new RegExp(`^\\d{${CLOSURE_CODE_LENGTH}}$`));

export const sendClosureCodeSchema = z.object({
  password: z.string().min(1).max(CLOSURE_PASSWORD_MAX_LENGTH).optional(),
});

export const createClosureRequestSchema = z.object({
  reason: z.string().trim().min(1).max(CLOSURE_REASON_MAX_LENGTH).optional(),
  code: closureCodeSchema,
  forfeitSmallBalance: z.boolean().optional(),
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

export const closureRequestIdParamSchema = z.object({ requestId: z.uuid() });

export const identityRecordParamSchema = z.object({ userId: z.uuid() });

export const completeClosureRequestSchema = z.object({ note: noteSchema });

export const cancelClosureRequestSchema = z.object({ note: noteSchema.optional() });

export type SendClosureCodeBody = z.infer<typeof sendClosureCodeSchema>;
export type CreateClosureRequestBody = z.infer<typeof createClosureRequestSchema>;
export type ReopenAccountBody = z.infer<typeof reopenAccountSchema>;
export type ListClosureRequestsQuery = z.infer<typeof listClosureRequestsQuerySchema>;
export type ClosureRequestIdParam = z.infer<typeof closureRequestIdParamSchema>;
export type IdentityRecordParam = z.infer<typeof identityRecordParamSchema>;
export type CompleteClosureRequestBody = z.infer<typeof completeClosureRequestSchema>;
export type CancelClosureRequestBody = z.infer<typeof cancelClosureRequestSchema>;
