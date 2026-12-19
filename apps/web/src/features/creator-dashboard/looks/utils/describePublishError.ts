import { ApiClientError } from "@/shared/lib/apiClient";
import { getErrorMessage } from "@/shared/lib/errorMessages";
import { formatNepalDate } from "@/shared/lib/nepalFormatting";

export const PublishErrorCode = {
  ONLY_SHOPPERS_CAN_POST: "ONLY_SHOPPERS_CAN_POST",
  ACCOUNT_NOT_ACTIVE: "ACCOUNT_NOT_ACTIVE",
  EMAIL_NOT_VERIFIED: "EMAIL_NOT_VERIFIED",
  POSTING_RESTRICTED: "POSTING_RESTRICTED",
  AGREEMENT_REQUIRED: "AGREEMENT_REQUIRED",
  POSTING_QUOTA_REACHED: "POSTING_QUOTA_REACHED",
  TAGGING_REQUIRES_MUSE: "TAGGING_REQUIRES_MUSE",
} as const;

const POSTING_RESTRICTED_WITHOUT_DATE = "Posting is paused on your account for now.";

const readRestrictedUntil = (details: unknown): string | null => {
  if (typeof details !== "object" || details === null) return null;
  if (!("restrictedUntil" in details)) return null;
  const { restrictedUntil } = details;
  if (typeof restrictedUntil !== "string") return null;
  return Number.isNaN(Date.parse(restrictedUntil)) ? null : restrictedUntil;
};

export const describePublishError = (error: unknown): string => {
  if (!(error instanceof ApiClientError)) return getErrorMessage(error);

  switch (error.code) {
    case PublishErrorCode.ONLY_SHOPPERS_CAN_POST:
      return "Only shopper accounts can post looks.";
    case PublishErrorCode.ACCOUNT_NOT_ACTIVE:
      return "Your account can't post right now. Contact support if you think this is a mistake.";
    case PublishErrorCode.EMAIL_NOT_VERIFIED:
      return "Please verify your email address before posting. Check your inbox for the verification link.";
    case PublishErrorCode.POSTING_RESTRICTED: {
      const restrictedUntil = readRestrictedUntil(error.details);
      return restrictedUntil
        ? `You can post again on ${formatNepalDate(restrictedUntil)}.`
        : POSTING_RESTRICTED_WITHOUT_DATE;
    }
    case PublishErrorCode.AGREEMENT_REQUIRED:
      return "Please accept the community guidelines to post, then try again.";
    case PublishErrorCode.POSTING_QUOTA_REACHED:
      return "You've reached today's posting limit. Come back tomorrow to share more.";
    case PublishErrorCode.TAGGING_REQUIRES_MUSE:
      return "Tagging products is available to muses only. Remove the tags and try again.";
    default:
      return getErrorMessage(error);
  }
};
