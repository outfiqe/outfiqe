import { z } from "zod";

import { LegalHoldReason, LegalHoldStatus, LegalHoldTarget } from "#generated/prisma/enums.js";

import {
  DEFAULT_LEGAL_HOLD_PAGE_SIZE,
  LEGAL_HOLD_NOTE_MAX_LENGTH,
  MAX_LEGAL_HOLD_PAGE_SIZE,
} from "./legal-holds.constants.js";

const noteSchema = z.string().trim().min(1).max(LEGAL_HOLD_NOTE_MAX_LENGTH);

export const createLegalHoldSchema = z.object({
  targetType: z.enum(LegalHoldTarget),
  targetId: z.uuid(),
  reason: z.enum(LegalHoldReason),
  note: noteSchema,
  reviewDueAt: z.coerce.date(),
});

export const extendLegalHoldReviewSchema = z.object({
  reviewDueAt: z.coerce.date(),
  note: noteSchema,
});

export const releaseLegalHoldSchema = z.object({ note: noteSchema });

export const legalHoldIdParamSchema = z.object({ holdId: z.uuid() });

export const listLegalHoldsQuerySchema = z.object({
  status: z.enum(LegalHoldStatus).optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_LEGAL_HOLD_PAGE_SIZE)
    .default(DEFAULT_LEGAL_HOLD_PAGE_SIZE),
});

export type CreateLegalHoldBody = z.infer<typeof createLegalHoldSchema>;
export type ExtendLegalHoldReviewBody = z.infer<typeof extendLegalHoldReviewSchema>;
export type ReleaseLegalHoldBody = z.infer<typeof releaseLegalHoldSchema>;
export type LegalHoldIdParam = z.infer<typeof legalHoldIdParamSchema>;
export type ListLegalHoldsQuery = z.infer<typeof listLegalHoldsQuerySchema>;
