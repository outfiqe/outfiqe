import "server-only";

import type {
  PolicyDocumentType,
  PublicPolicyVersion,
  PublicPolicyVersionSummary,
} from "@outfiqe/types";
import * as Sentry from "@sentry/nextjs";

import { ServerApiError, serverApiRequest } from "@/shared/lib/serverApiClient";
import { SHARED_CONTENT_REVALIDATE_SECONDS } from "@/shared/lib/serverCacheTags";

const VERSION_HISTORY_PAGE_SIZE = 100;
const POLICY_NOT_FOUND_ERROR_CODE = "POLICY_VERSION_NOT_FOUND";

export type CurrentPolicyResult =
  | { status: "current"; policy: PublicPolicyVersion }
  | { status: "none" }
  | { status: "unavailable" };

const cachedRequest = <Result>(path: string): Promise<Result> =>
  serverApiRequest<Result>(path, { revalidateSeconds: SHARED_CONTENT_REVALIDATE_SECONDS });

export const getCurrentPolicyServer = async (
  documentType: PolicyDocumentType,
): Promise<CurrentPolicyResult> => {
  try {
    const policy = await cachedRequest<PublicPolicyVersion>(`/policies/${documentType}`);
    return { status: "current", policy };
  } catch (error) {
    if (error instanceof ServerApiError && error.code === POLICY_NOT_FOUND_ERROR_CODE) {
      return { status: "none" };
    }
    Sentry.captureException(error, { tags: { feature: "policies", documentType } });
    return { status: "unavailable" };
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
