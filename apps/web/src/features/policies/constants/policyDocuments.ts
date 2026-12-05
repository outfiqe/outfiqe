import type { PolicyDocumentType } from "@outfiqe/types";

export const POLICY_DOCUMENT_SLUGS: Record<PolicyDocumentType, string> = {
  TERMS_OF_SERVICE: "terms",
  PRIVACY_POLICY: "privacy",
  SELLER_AGREEMENT: "brand-terms",
  CREATOR_TERMS: "creator-terms",
  RETURNS_POLICY: "returns-policy",
  SHIPPING_POLICY: "shipping-policy",
  COOKIE_POLICY: "cookies",
  COMMUNITY_GUIDELINES: "community-guidelines",
};

export const SIGNUP_DOCUMENT_TYPES: readonly PolicyDocumentType[] = [
  "TERMS_OF_SERVICE",
  "PRIVACY_POLICY",
];

export const buildPolicyPath = (documentType: PolicyDocumentType): string =>
  `/legal/${POLICY_DOCUMENT_SLUGS[documentType]}`;

export const buildPolicyVersionPath = (
  documentType: PolicyDocumentType,
  versionNumber: number,
): string => `/legal/history/${POLICY_DOCUMENT_SLUGS[documentType]}/${versionNumber}`;

const isPolicyDocumentType = (value: string): value is PolicyDocumentType =>
  value in POLICY_DOCUMENT_SLUGS;

export const findDocumentTypeBySlug = (slug: string): PolicyDocumentType | undefined =>
  Object.keys(POLICY_DOCUMENT_SLUGS)
    .filter(isPolicyDocumentType)
    .find((documentType) => POLICY_DOCUMENT_SLUGS[documentType] === slug);
