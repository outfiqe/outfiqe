const ORIGIN_PROBE = "https://same-origin.invalid";
const ROOT_PATH_PREFIX = "/";
const PROTOCOL_RELATIVE_PREFIX = "//";
const CONTROL_CHARACTER_OR_BACKSLASH_PATTERN = /[\p{Cc}\\]/u;

export const isSameOriginRelativePath = (candidate: string): boolean => {
  if (!candidate.startsWith(ROOT_PATH_PREFIX)) return false;
  if (candidate.startsWith(PROTOCOL_RELATIVE_PREFIX)) return false;
  if (CONTROL_CHARACTER_OR_BACKSLASH_PATTERN.test(candidate)) return false;

  const { origin, pathname } = new URL(candidate, ORIGIN_PROBE);

  return origin === ORIGIN_PROBE && !pathname.startsWith(PROTOCOL_RELATIVE_PREFIX);
};
