import { verifyPassword } from "#lib/password.utils.js";
import { auditLog } from "#modules/auth/auth.audit.js";
import type { UserRecord } from "#modules/users/user.types.js";

import { accountPrivacyErrors } from "./account-privacy.errors.js";

export const assertClosurePasswordConfirmed = async (
  { id: userId, passwordHash }: Pick<UserRecord, "id" | "passwordHash">,
  password: string | undefined,
  remoteIp: string | undefined,
): Promise<void> => {
  if (!passwordHash) return;
  if (!password) throw accountPrivacyErrors.passwordRequired();
  if (await verifyPassword(password, passwordHash)) return;

  auditLog("failure", "Account closure refused: current password incorrect", {
    event: "account_closure.invalid_current_password",
    userId,
    ip: remoteIp,
  });
  throw accountPrivacyErrors.incorrectPassword();
};
