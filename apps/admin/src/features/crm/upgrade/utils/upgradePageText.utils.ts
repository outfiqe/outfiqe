import type { SubscriptionStatusValue } from "../../billing/api/billingSchemas";
import { CRM_PAGE_TEXT } from "../../constants/crmPageContent";
import { CRM_BENEFITS, type CrmFeature } from "../constants/crmBenefits";

const PAID_SUBSCRIPTION_STATUSES: readonly SubscriptionStatusValue[] = [
  "ACTIVE",
  "PAST_DUE",
  "CANCELED",
];

const RENEWAL_DESCRIPTION = "Your CRM records are still saved. Choose a plan to open them again.";

export const hasHadCrmBefore = ({
  subscriptionStatus,
  trialEndsAt,
}: {
  subscriptionStatus: SubscriptionStatusValue | undefined;
  trialEndsAt: string | null | undefined;
}): boolean => {
  const hasPaidSubscription =
    subscriptionStatus !== undefined && PAID_SUBSCRIPTION_STATUSES.includes(subscriptionStatus);
  const hasFinishedTrial = typeof trialEndsAt === "string" && Date.parse(trialEndsAt) < Date.now();
  return hasPaidSubscription || hasFinishedTrial;
};

export const toUpgradePageText = (
  feature: CrmFeature | undefined,
  isRenewal: boolean,
): { title: string; description: string } => {
  const openingPhrase = feature ? CRM_BENEFITS[feature].openingPhrase : undefined;

  if (isRenewal) {
    return {
      title: `Renew to open ${openingPhrase ?? "your CRM"} again`,
      description: RENEWAL_DESCRIPTION,
    };
  }

  return openingPhrase
    ? {
        title: `Add the CRM to open ${openingPhrase}`,
        description: CRM_PAGE_TEXT.upgrade.description,
      }
    : CRM_PAGE_TEXT.upgrade;
};
