import "server-only";

import type { PlatformBusinessDetails } from "@outfiqe/types";

import { serverApiRequest } from "@/shared/lib/serverApiClient";
import { SHARED_CONTENT_REVALIDATE_SECONDS } from "@/shared/lib/serverCacheTags";

export const getBusinessDetailsServer = async (): Promise<PlatformBusinessDetails> => {
  try {
    return await serverApiRequest<PlatformBusinessDetails>("/business-details", {
      revalidateSeconds: SHARED_CONTENT_REVALIDATE_SECONDS,
    });
  } catch {
    return {};
  }
};
