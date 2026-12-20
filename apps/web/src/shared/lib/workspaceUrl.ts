import { buildTenantOrigin, TENANT_ADMIN_PATH } from "@outfiqe/utils";

const TENANT_BASE_DOMAIN = process.env.NEXT_PUBLIC_TENANT_BASE_DOMAIN ?? "localhost";

export const buildWorkspaceHomeUrl = (subdomain: string): string =>
  `${buildTenantOrigin(subdomain, TENANT_BASE_DOMAIN, window.location)}${TENANT_ADMIN_PATH}`;
