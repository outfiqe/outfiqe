import { isOnTenantHost } from "./tenantHost";

const CONFIGURED_WEB_URL = import.meta.env.VITE_WEB_URL ?? "http://localhost:3000";

const resolveMainSiteOrigin = (): string =>
  isOnTenantHost() ? window.location.origin : CONFIGURED_WEB_URL;

export const buildBrandPublicPageUrl = (brandId: string): string =>
  `${resolveMainSiteOrigin()}/brand/${encodeURIComponent(brandId)}`;
