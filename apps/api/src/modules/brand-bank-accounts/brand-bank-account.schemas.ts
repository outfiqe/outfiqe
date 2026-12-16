import { z } from "zod";

import {
  accountNumbersMatch,
  bankAccountFieldsSchema,
  CONFIRM_ACCOUNT_NUMBER_ISSUE,
} from "#lib/bank-account-body.schemas.js";
import { emailedCodeSchema } from "#lib/emailed-code.schemas.js";

export const createBrandBankAccountBodySchema = bankAccountFieldsSchema
  .extend({ code: emailedCodeSchema })
  .refine(accountNumbersMatch, CONFIRM_ACCOUNT_NUMBER_ISSUE);

export type CreateBrandBankAccountBody = z.infer<typeof createBrandBankAccountBodySchema>;

export const setDefaultBrandBankAccountBodySchema = z.object({ code: emailedCodeSchema });

export type SetDefaultBrandBankAccountBody = z.infer<typeof setDefaultBrandBankAccountBodySchema>;
