import type { PolicyDocumentType } from "#generated/prisma/enums.js";

import { policyErrors } from "./policy.errors.js";
import { policyRepository } from "./policy.repository.js";
import type { VersionHistoryQuery } from "./policy.schemas.js";
import type {
  PublicPolicyVersion,
  PublicPolicyVersionSummary,
  VersionNumberPage,
} from "./policy.types.js";

const requireFound = (version: PublicPolicyVersion | null): PublicPolicyVersion => {
  if (!version) throw policyErrors.versionNotFound();
  return version;
};

export const policyService = {
  async listCurrent(): Promise<{ versions: PublicPolicyVersionSummary[] }> {
    return { versions: await policyRepository.listCurrentVersions(new Date()) };
  },

  async getCurrent(documentType: PolicyDocumentType): Promise<PublicPolicyVersion> {
    return requireFound(await policyRepository.findCurrentVersion(documentType, new Date()));
  },

  async getVersion(
    documentType: PolicyDocumentType,
    versionNumber: number,
  ): Promise<PublicPolicyVersion> {
    return requireFound(await policyRepository.findPublishedVersion(documentType, versionNumber));
  },

  listHistory(
    documentType: PolicyDocumentType,
    query: VersionHistoryQuery,
  ): Promise<VersionNumberPage<PublicPolicyVersionSummary>> {
    return policyRepository.listPublishedHistory(documentType, query);
  },
};
