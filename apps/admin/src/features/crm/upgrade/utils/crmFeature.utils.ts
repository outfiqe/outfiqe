import { CRM_UPGRADE_PATH } from "@/components/adminSidebarNavItems";
import { isPathWithin } from "@/lib/isPathWithin";

import { CRM_BENEFITS, CRM_FEATURE_KEYS, type CrmFeature } from "../constants/crmBenefits";

export const readCrmFeature = (requested: unknown): CrmFeature | undefined =>
  CRM_FEATURE_KEYS.find((feature) => feature === requested);

export const findCrmFeatureForPath = (pathname: string): CrmFeature | undefined =>
  CRM_FEATURE_KEYS.find((feature) => isPathWithin(pathname, CRM_BENEFITS[feature].path));

export const toCrmUpgradeHref = (pathname: string): string => {
  const feature = findCrmFeatureForPath(pathname);
  return feature ? `${CRM_UPGRADE_PATH}?feature=${feature}` : CRM_UPGRADE_PATH;
};

export const resolveSidebarPathname = (pathname: string, requestedFeature: unknown): string => {
  const feature = readCrmFeature(requestedFeature);
  return pathname === CRM_UPGRADE_PATH && feature ? CRM_BENEFITS[feature].path : pathname;
};
