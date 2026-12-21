import {
  CRM_PROMO_DISMISSAL_KEY_PREFIX,
  CRM_PROMO_DISMISSED_VALUE,
} from "../constants/promoDismissal";

const toDismissalKey = (organizationId: string): string =>
  `${CRM_PROMO_DISMISSAL_KEY_PREFIX}${organizationId}`;

export const readPromoDismissed = (organizationId: string): boolean => {
  try {
    return (
      window.localStorage.getItem(toDismissalKey(organizationId)) === CRM_PROMO_DISMISSED_VALUE
    );
  } catch {
    return false;
  }
};

export const writePromoDismissed = (organizationId: string): void => {
  try {
    window.localStorage.setItem(toDismissalKey(organizationId), CRM_PROMO_DISMISSED_VALUE);
  } catch {
    return;
  }
};
