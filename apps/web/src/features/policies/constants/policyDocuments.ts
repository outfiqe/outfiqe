import type { PolicyDocumentType } from "@outfiqe/types";
import {
  buildPolicyDocumentPath,
  POLICY_DOCUMENT_SLUGS,
  SHOPPER_SIGNUP_POLICY_DOCUMENT_TYPES,
  SIGNUP_POLICY_DOCUMENT_TYPES,
} from "@outfiqe/utils";

export { POLICY_DOCUMENT_SLUGS };

export const SIGNUP_DOCUMENT_TYPES: readonly PolicyDocumentType[] = SIGNUP_POLICY_DOCUMENT_TYPES;

export const SHOPPER_SIGNUP_DOCUMENT_TYPES: readonly PolicyDocumentType[] =
  SHOPPER_SIGNUP_POLICY_DOCUMENT_TYPES;

export const buildPolicyPath = (documentType: PolicyDocumentType): string =>
  buildPolicyDocumentPath(documentType);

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
