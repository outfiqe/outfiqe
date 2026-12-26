export const TENANT_SUBDOMAIN_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export const RESERVED_TENANT_SUBDOMAINS = [
  "www",
  "api",
  "admin",
  "app",
  "mail",
  "ftp",
  "staging",
  "localhost",
  "crm",
];

export const extractTenantSubdomain = (hostHeader: string, baseDomain: string): string | null => {
  const host = (hostHeader.split(":").at(0) ?? "").toLowerCase();
  const base = baseDomain.toLowerCase();

  if (host === base || !host.endsWith(`.${base}`)) return null;

  const candidate = host.slice(0, host.length - base.length - 1);
  if (!TENANT_SUBDOMAIN_REGEX.test(candidate) || RESERVED_TENANT_SUBDOMAINS.includes(candidate)) {
    return null;
  }

  return candidate;
};

export const isTenantHost = (hostHeader: string, baseDomain: string): boolean =>
  extractTenantSubdomain(hostHeader, baseDomain) !== null;

export const TENANT_ADMIN_PATH = "/admin";

export type TenantOriginLocation = { protocol: string; port: string };

export const buildTenantOrigin = (
  subdomain: string,
  baseDomain: string,
  { protocol, port }: TenantOriginLocation,
): string => `${protocol}//${subdomain}.${baseDomain}${port ? `:${port}` : ""}`;

export const WORKSPACE_TRIAL_LIMITS = {
  MIN_DAYS: 1,
  MAX_DAYS: 365,
  MIN_STAFF_SEATS: 1,
  MAX_STAFF_SEATS: 50,
  DEFAULT_STAFF_SEATS: 1,
} as const;

export const OWNER_HANDOFF_STATUS = {
  AWAITING_OWNER: "AWAITING_OWNER",
  HANDOFF_EXPIRED: "HANDOFF_EXPIRED",
  NO_OWNER_INVITED: "NO_OWNER_INVITED",
} as const;

export type OwnerHandoffStatus = (typeof OWNER_HANDOFF_STATUS)[keyof typeof OWNER_HANDOFF_STATUS];
