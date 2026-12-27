export const APPROVAL_NOTE_MIN_LENGTH = 10;
export const APPROVAL_NOTE_MAX_LENGTH = 500;

export type BusinessDetailsGap = "NOT_ADDED" | "SENT_BACK";

export const BUSINESS_DETAILS_GAP_MESSAGES: Record<BusinessDetailsGap, string> = {
  NOT_ADDED: "Add your business details before adding a product.",
  SENT_BACK: "Your business details were sent back. Update them before adding a product.",
};

type BusinessDetailsOverview = { verification: { status: string } | null };

export const findBusinessDetailsGap = (
  overview: BusinessDetailsOverview | undefined,
): BusinessDetailsGap | null => {
  if (!overview) return null;
  if (!overview.verification) return "NOT_ADDED";
  return overview.verification.status === "REJECTED" ? "SENT_BACK" : null;
};
