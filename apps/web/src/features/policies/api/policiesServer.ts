import "server-only";

import type {
  PolicyDocumentType,
  PublicPolicyVersion,
  PublicPolicyVersionSummary,
} from "@outfiqe/types";

import { serverApiRequest } from "@/shared/lib/serverApiClient";
import { SHARED_CONTENT_REVALIDATE_SECONDS } from "@/shared/lib/serverCacheTags";

const VERSION_HISTORY_PAGE_SIZE = 100;

const cachedRequest = <Result>(path: string): Promise<Result> =>
  serverApiRequest<Result>(path, { revalidateSeconds: SHARED_CONTENT_REVALIDATE_SECONDS });

export const getCurrentPolicyServer = async (
  documentType: PolicyDocumentType,
): Promise<PublicPolicyVersion | null> => {
  try {
    return await cachedRequest<PublicPolicyVersion>(`/policies/${documentType}`);
  } catch {
    return null;
  }
};

export const getPolicyVersionServer = async (
  documentType: PolicyDocumentType,
  versionNumber: number,
): Promise<PublicPolicyVersion | null> => {
  try {
    return await cachedRequest<PublicPolicyVersion>(
      `/policies/${documentType}/versions/${versionNumber}`,
    );
  } catch {
    return null;
  }
};

export const getPolicyHistoryServer = async (
  documentType: PolicyDocumentType,
): Promise<PublicPolicyVersionSummary[] | null> => {
  try {
    const { versions } = await cachedRequest<{ versions: PublicPolicyVersionSummary[] }>(
      `/policies/${documentType}/versions?limit=${VERSION_HISTORY_PAGE_SIZE}`,
    );
    return versions;
  } catch {
    return null;
  }
};
