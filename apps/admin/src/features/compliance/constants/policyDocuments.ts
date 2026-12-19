import type { PolicyDocumentType } from "@outfiqe/types";

export const POLICY_DOCUMENT_TYPE_VALUES = [
  "TERMS_OF_SERVICE",
  "PRIVACY_POLICY",
  "SELLER_AGREEMENT",
  "CREATOR_TERMS",
  "RETURNS_POLICY",
  "SHIPPING_POLICY",
  "COOKIE_POLICY",
  "COMMUNITY_GUIDELINES",
] as const satisfies readonly PolicyDocumentType[];

export const POLICY_DOCUMENT_LABELS: Record<PolicyDocumentType, string> = {
  TERMS_OF_SERVICE: "Terms of service",
  PRIVACY_POLICY: "Privacy policy",
  SELLER_AGREEMENT: "Seller agreement",
  CREATOR_TERMS: "Muse terms",
  RETURNS_POLICY: "Returns policy",
  SHIPPING_POLICY: "Shipping policy",
  COOKIE_POLICY: "Cookie policy",
  COMMUNITY_GUIDELINES: "Community guidelines",
};

export const POLICY_ACCEPTANCE_NOTES: Record<PolicyDocumentType, string> = {
  TERMS_OF_SERVICE: "Every signed-in shopper and brand account is asked to accept this.",
  PRIVACY_POLICY: "Every signed-in shopper and brand account is asked to accept this.",
  SELLER_AGREEMENT: "Each brand owner is asked to accept this for their brand.",
  CREATOR_TERMS: "Muses and muse applicants are asked to accept this.",
  RETURNS_POLICY: "Published for reading. Nobody is asked to accept it.",
  SHIPPING_POLICY: "Published for reading. Nobody is asked to accept it.",
  COOKIE_POLICY: "Published for reading. Nobody is asked to accept it.",
  COMMUNITY_GUIDELINES: "Shoppers are asked to accept this the first time they post a look.",
};
