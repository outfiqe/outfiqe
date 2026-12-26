export const POLICY_DOCUMENT_SLUGS = {
  TERMS_OF_SERVICE: "terms",
  PRIVACY_POLICY: "privacy",
  SELLER_AGREEMENT: "brand-terms",
  CREATOR_TERMS: "creator-terms",
  RETURNS_POLICY: "returns-policy",
  SHIPPING_POLICY: "shipping-policy",
  COOKIE_POLICY: "cookies",
  COMMUNITY_GUIDELINES: "community-guidelines",
} as const;

export const SIGNUP_POLICY_DOCUMENT_TYPES = ["TERMS_OF_SERVICE", "PRIVACY_POLICY"] as const;

export const SHOPPER_SIGNUP_POLICY_DOCUMENT_TYPES = [
  ...SIGNUP_POLICY_DOCUMENT_TYPES,
  "COMMUNITY_GUIDELINES",
] as const;

export const buildPolicyDocumentPath = (documentType: keyof typeof POLICY_DOCUMENT_SLUGS): string =>
  `/legal/${POLICY_DOCUMENT_SLUGS[documentType]}`;
