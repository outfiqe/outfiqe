import { EmailedCodePurpose } from "#constants/enums/emailed-code.enum.js";

import { seedEmailedCode, TEST_EMAILED_CODE } from "./emailed-code-fixtures.js";

export const TEST_CLOSURE_CODE = TEST_EMAILED_CODE;

export const seedClosureCode = (userId: string, code: string = TEST_CLOSURE_CODE): Promise<void> =>
  seedEmailedCode(EmailedCodePurpose.ACCOUNT_CLOSURE, userId, code);
