import { IS_DEPLOYED } from "#config/app-env.js";

const MALFORMED_ORIGIN_ALLOWED = false;
const SECURE_ORIGIN_PROTOCOL = "https:";

export const isTenantOrigin = (
  origin: string,
  baseDomain: string,
  requiresHttps: boolean = IS_DEPLOYED,
): boolean => {
  let hostname: string;
  let protocol: string;
  try {
    ({ hostname, protocol } = new URL(origin));
  } catch {
    return MALFORMED_ORIGIN_ALLOWED;
  }

  if (requiresHttps && protocol !== SECURE_ORIGIN_PROTOCOL) return false;

  const host = hostname.toLowerCase();
  const base = baseDomain.toLowerCase();
  return host === base || host.endsWith(`.${base}`);
};

export const isAllowedOrigin = (
  origin: string | undefined,
  allowedOrigins: string[],
  tenantBaseDomain: string,
  requiresHttps: boolean = IS_DEPLOYED,
): boolean =>
  !origin ||
  allowedOrigins.includes(origin) ||
  isTenantOrigin(origin, tenantBaseDomain, requiresHttps);
