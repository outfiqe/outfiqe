import type { PolicyDocumentType } from "@outfiqe/types";

import { COMPLIANCE_QUERY_ROOT } from "../../constants/compliance.constants";

export const AGREEMENTS_KEY = [COMPLIANCE_QUERY_ROOT, "agreements"] as const;

export const versionListKey = (documentType: PolicyDocumentType) =>
  [...AGREEMENTS_KEY, "versions", documentType] as const;

export const versionDetailKey = (versionId: string) =>
  [...AGREEMENTS_KEY, "version", versionId] as const;
