import { isOnTenantHost } from "./tenantHost";

const CONFIGURED_WEB_URL = import.meta.env.VITE_WEB_URL ?? "http://localhost:3000";

const resolveMainSiteOrigin = (): string =>
  isOnTenantHost() ? window.location.origin : CONFIGURED_WEB_URL;

const COMPLIANCE_PAGE_PATH = "/compliance";

export const buildBrandCompliancePageUrl = (): string =>
  `${resolveMainSiteOrigin()}${COMPLIANCE_PAGE_PATH}`;

export const buildBrandPublicPageUrl = (brandId: string): string =>
  `${resolveMainSiteOrigin()}/brand/${encodeURIComponent(brandId)}`;

export const buildPublicProductUrl = (productId: string): string =>
  `${resolveMainSiteOrigin()}/product/${encodeURIComponent(productId)}`;

export const buildPublicCreatorUrl = (creatorHandle: string): string =>
  `${resolveMainSiteOrigin()}/creator/${encodeURIComponent(creatorHandle)}`;

export const buildPublicLookUrl = (creatorHandle: string, lookId: string): string =>
  `${buildPublicCreatorUrl(creatorHandle)}?look=${encodeURIComponent(lookId)}`;
