import type { z } from "zod";

import {
  ACCOUNT_NUMBERS_MATCH_ISSUE,
  accountNumbersMatch,
  bankAccountFieldsSchema,
} from "@/features/bank-accounts";

export const closurePayoutDetailsSchema = bankAccountFieldsSchema
  .omit({ qrCodeImageUrl: true })
  .refine(accountNumbersMatch, ACCOUNT_NUMBERS_MATCH_ISSUE);
export type ClosurePayoutDetailsInput = z.infer<typeof closurePayoutDetailsSchema>;

export const CLOSURE_PAYOUT_LINK_INVALID_CODE = "CLOSURE_PAYOUT_LINK_INVALID";
