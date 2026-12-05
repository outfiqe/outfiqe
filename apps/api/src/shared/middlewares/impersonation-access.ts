import { SAFE_HTTP_METHODS } from "#constants/http.constants.js";
import type { AuthPrincipal } from "#types/token.types.js";

export const isBlockedByReadOnlyImpersonation = (
  { impersonation }: AuthPrincipal,
  method: string,
): boolean =>
  impersonation !== undefined && impersonation.scope !== "write" && !SAFE_HTTP_METHODS.has(method);
