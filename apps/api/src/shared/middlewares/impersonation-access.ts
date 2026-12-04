import type { AuthPrincipal } from "#types/token.types.js";

const SAFE_HTTP_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export const isBlockedByReadOnlyImpersonation = (
  { impersonation }: AuthPrincipal,
  method: string,
): boolean =>
  impersonation !== undefined && impersonation.scope !== "write" && !SAFE_HTTP_METHODS.has(method);
