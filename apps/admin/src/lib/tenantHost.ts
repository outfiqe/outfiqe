import {
  buildTenantOrigin as buildTenantOriginFor,
  extractTenantSubdomain,
  isTenantHost,
} from "@outfiqe/utils";

const TENANT_BASE_DOMAIN = import.meta.env.VITE_TENANT_BASE_DOMAIN ?? "localhost";

export const isOnTenantHost = (): boolean =>
  isTenantHost(window.location.hostname, TENANT_BASE_DOMAIN);

export const TENANT_CRM_PATH = "/admin/crm";

export const getCurrentTenantSubdomain = (): string | null =>
  extractTenantSubdomain(window.location.hostname, TENANT_BASE_DOMAIN);

export const buildTenantOrigin = (subdomain: string): string =>
  buildTenantOriginFor(subdomain, TENANT_BASE_DOMAIN, window.location);

export const buildTenantWorkspaceUrl = (subdomain: string): string =>
  `${buildTenantOrigin(subdomain)}${TENANT_CRM_PATH}`;
