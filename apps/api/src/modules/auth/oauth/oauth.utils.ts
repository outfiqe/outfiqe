import { isSameOriginRelativePath } from "@outfiqe/utils";

const SAFE_REDIRECT_FALLBACK = "/";

export const sanitizeOAuthRedirectPath = (candidate: string | undefined): string =>
  candidate && isSameOriginRelativePath(candidate) ? candidate : SAFE_REDIRECT_FALLBACK;
