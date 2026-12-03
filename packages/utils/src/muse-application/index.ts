export const MUSE_TERMS_VERSION = "2026-12-04";

export const MUSE_APPLICATION_MIN_PHOTOS = 3;
export const MUSE_APPLICATION_MAX_PHOTOS = 5;

export const MUSE_INTRODUCTION_MIN_LENGTH = 30;
export const MUSE_INTRODUCTION_MAX_LENGTH = 600;
export const MUSE_WHY_MUSE_MIN_LENGTH = 30;
export const MUSE_WHY_MUSE_MAX_LENGTH = 600;
export const MUSE_CONTENT_EXPERIENCE_MAX_LENGTH = 600;
export const MUSE_PREFERRED_CHANNEL_MAX_LENGTH = 100;

export const MUSE_STYLE_INTEREST_MIN = 1;
export const MUSE_STYLE_INTEREST_MAX = 6;

export const MUSE_REAPPLY_COOLDOWN_DAYS = 30;
export const MUSE_REOPEN_WINDOW_DAYS = 14;
export const MUSE_APPLICATION_PHOTO_RETENTION_DAYS = 90;

export const MUSE_REVIEW_MESSAGE_MIN_LENGTH = 10;
export const MUSE_REVIEW_MESSAGE_MAX_LENGTH = 500;
export const MUSE_INTERNAL_NOTE_MIN_LENGTH = 1;
export const MUSE_INTERNAL_NOTE_MAX_LENGTH = 2000;

export const MUSE_STYLE_INTERESTS = [
  { value: "streetwear", label: "Streetwear" },
  { value: "ethnic-traditional", label: "Ethnic and traditional" },
  { value: "minimal", label: "Minimal" },
  { value: "thrift-vintage", label: "Thrift and vintage" },
  { value: "formal", label: "Formal" },
  { value: "sporty", label: "Sporty" },
  { value: "boho", label: "Boho" },
  { value: "party", label: "Party" },
] as const;

export type MuseStyleInterest = (typeof MUSE_STYLE_INTERESTS)[number]["value"];

export const MUSE_STYLE_INTEREST_VALUES = MUSE_STYLE_INTERESTS.map(
  (styleInterest) => styleInterest.value,
) as [MuseStyleInterest, ...MuseStyleInterest[]];

export const MUSE_SOCIAL_PLATFORM = {
  INSTAGRAM: "INSTAGRAM",
  FACEBOOK: "FACEBOOK",
  YOUTUBE: "YOUTUBE",
  TIKTOK: "TIKTOK",
  OTHER: "OTHER",
} as const;

export type MuseSocialPlatformValue =
  (typeof MUSE_SOCIAL_PLATFORM)[keyof typeof MUSE_SOCIAL_PLATFORM];

export const MUSE_SOCIAL_PLATFORM_LABELS: Record<MuseSocialPlatformValue, string> = {
  INSTAGRAM: "Instagram",
  FACEBOOK: "Facebook",
  YOUTUBE: "YouTube",
  TIKTOK: "TikTok",
  OTHER: "Other",
};

export type NormalizedMuseSocialProfile = {
  handle: string;
  profileUrl: string;
};

const MAX_OTHER_PROFILE_HANDLE_LENGTH = 200;
const MAX_PROFILE_INPUT_LENGTH = 300;
const REQUIRED_PROTOCOL = "https:";
const URL_SCHEME_SEPARATOR = "://";
const FIRST_PATH_SEGMENT_INDEX = 0;
const SECOND_PATH_SEGMENT_INDEX = 1;
const HANDLE_PREFIX = "@";
const PATH_SEPARATOR = "/";
const IPV6_HOST_PREFIX = "[";
const HOST_LABEL_SEPARATOR = ".";
const MIN_HOST_LABEL_COUNT = 2;

const IPV4_LITERAL_REGEX = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const LEADING_SUBDOMAIN_REGEX = /^(?:www|m|mobile|web)\./;
const TRAILING_SLASHES_REGEX = /\/+$/;
const NUMERIC_ID_REGEX = /^\d{5,25}$/;
const YOUTUBE_CHANNEL_ID_REGEX = /^UC[\w-]{20,30}$/;
const INTERNAL_HOST_SUFFIXES = [".local", ".localhost", ".internal", ".lan", ".home", ".corp"];

const PLATFORM_HOSTS: Record<Exclude<MuseSocialPlatformValue, "OTHER">, readonly string[]> = {
  INSTAGRAM: ["instagram.com"],
  FACEBOOK: ["facebook.com", "fb.com"],
  YOUTUBE: ["youtube.com"],
  TIKTOK: ["tiktok.com"],
};

const HANDLE_REGEX: Record<Exclude<MuseSocialPlatformValue, "OTHER">, RegExp> = {
  INSTAGRAM: /^[a-z0-9._]{1,30}$/,
  FACEBOOK: /^[a-z0-9.]{5,50}$/,
  YOUTUBE: /^[a-z0-9._-]{3,30}$/,
  TIKTOK: /^[a-z0-9._]{2,24}$/,
};

const RESERVED_FIRST_SEGMENTS = new Set([
  "p",
  "reel",
  "reels",
  "explore",
  "accounts",
  "stories",
  "watch",
  "results",
  "playlist",
  "hashtag",
  "login",
  "sharer",
  "share",
  "groups",
  "pages",
  "events",
  "tv",
  "discover",
  "foryou",
  "search",
]);

const FACEBOOK_NUMERIC_PROFILE_PATH = "profile.php";
const FACEBOOK_NUMERIC_PROFILE_PARAM = "id";
const YOUTUBE_CHANNEL_SEGMENT = "channel";

const PROFILE_URL_BUILDERS: Record<
  Exclude<MuseSocialPlatformValue, "OTHER">,
  (handle: string) => string
> = {
  INSTAGRAM: (handle) => `https://www.instagram.com/${handle}/`,
  FACEBOOK: (handle) => `https://www.facebook.com/${handle}`,
  YOUTUBE: (handle) => `https://www.youtube.com/@${handle}`,
  TIKTOK: (handle) => `https://www.tiktok.com/@${handle}`,
};

const stripLeadingHandlePrefix = (value: string): string =>
  value.startsWith(HANDLE_PREFIX) ? value.slice(HANDLE_PREFIX.length) : value;

const stripLeadingSubdomain = (hostname: string): string =>
  hostname.replace(LEADING_SUBDOMAIN_REGEX, "");

const isIpLiteralHost = (hostname: string): boolean =>
  hostname.startsWith(IPV6_HOST_PREFIX) || IPV4_LITERAL_REGEX.test(hostname);

const isInternalHost = (hostname: string): boolean =>
  hostname === "localhost" ||
  INTERNAL_HOST_SUFFIXES.some((internalSuffix) => hostname.endsWith(internalSuffix)) ||
  hostname.split(HOST_LABEL_SEPARATOR).length < MIN_HOST_LABEL_COUNT;

const looksLikeUrl = (value: string): boolean =>
  value.includes(URL_SCHEME_SEPARATOR) || value.includes(PATH_SEPARATOR);

const parseHttpsUrl = (value: string): URL | null => {
  const withScheme = value.includes(URL_SCHEME_SEPARATOR)
    ? value
    : `${REQUIRED_PROTOCOL}//${value}`;
  try {
    const parsedUrl = new URL(withScheme);
    const hasCredentials = parsedUrl.username !== "" || parsedUrl.password !== "";
    const hasCustomPort = parsedUrl.port !== "";
    if (parsedUrl.protocol !== REQUIRED_PROTOCOL || hasCredentials || hasCustomPort) return null;
    if (isIpLiteralHost(parsedUrl.hostname) || isInternalHost(parsedUrl.hostname)) return null;
    return parsedUrl;
  } catch {
    return null;
  }
};

const listPathSegments = (parsedUrl: URL): string[] =>
  parsedUrl.pathname.split(PATH_SEPARATOR).filter((segment) => segment !== "");

const isAllowedPlatformHost = (
  platform: Exclude<MuseSocialPlatformValue, "OTHER">,
  hostname: string,
): boolean => PLATFORM_HOSTS[platform].includes(stripLeadingSubdomain(hostname));

const buildPlatformProfile = (
  platform: Exclude<MuseSocialPlatformValue, "OTHER">,
  rawHandle: string,
): NormalizedMuseSocialProfile | null => {
  const handle = stripLeadingHandlePrefix(rawHandle).toLowerCase();
  if (RESERVED_FIRST_SEGMENTS.has(handle) || !HANDLE_REGEX[platform].test(handle)) return null;
  return { handle, profileUrl: PROFILE_URL_BUILDERS[platform](handle) };
};

const normalizeFacebookUrl = (parsedUrl: URL): NormalizedMuseSocialProfile | null => {
  const [firstSegment] = listPathSegments(parsedUrl);
  if (firstSegment === FACEBOOK_NUMERIC_PROFILE_PATH) {
    const numericId = parsedUrl.searchParams.get(FACEBOOK_NUMERIC_PROFILE_PARAM) ?? "";
    if (!NUMERIC_ID_REGEX.test(numericId)) return null;
    return {
      handle: `id:${numericId}`,
      profileUrl: `https://www.facebook.com/${FACEBOOK_NUMERIC_PROFILE_PATH}?${FACEBOOK_NUMERIC_PROFILE_PARAM}=${numericId}`,
    };
  }
  return firstSegment ? buildPlatformProfile("FACEBOOK", firstSegment) : null;
};

const normalizeYoutubeUrl = (parsedUrl: URL): NormalizedMuseSocialProfile | null => {
  const segments = listPathSegments(parsedUrl);
  const firstSegment = segments[FIRST_PATH_SEGMENT_INDEX];
  if (!firstSegment) return null;

  if (firstSegment === YOUTUBE_CHANNEL_SEGMENT) {
    const channelId = segments[SECOND_PATH_SEGMENT_INDEX] ?? "";
    if (!YOUTUBE_CHANNEL_ID_REGEX.test(channelId)) return null;
    return {
      handle: `channel:${channelId.toLowerCase()}`,
      profileUrl: `https://www.youtube.com/${YOUTUBE_CHANNEL_SEGMENT}/${channelId}`,
    };
  }

  return firstSegment.startsWith(HANDLE_PREFIX)
    ? buildPlatformProfile("YOUTUBE", firstSegment)
    : null;
};

const normalizeFirstSegmentUrl = (
  platform: Exclude<MuseSocialPlatformValue, "OTHER">,
  parsedUrl: URL,
  isHandlePrefixRequired: boolean,
): NormalizedMuseSocialProfile | null => {
  const [firstSegment] = listPathSegments(parsedUrl);
  if (!firstSegment) return null;
  if (isHandlePrefixRequired && !firstSegment.startsWith(HANDLE_PREFIX)) return null;
  return buildPlatformProfile(platform, firstSegment);
};

const normalizeOtherUrl = (parsedUrl: URL): NormalizedMuseSocialProfile | null => {
  const hostname = parsedUrl.hostname.toLowerCase();
  const pathname = parsedUrl.pathname.replace(TRAILING_SLASHES_REGEX, "");
  const handle = `${hostname}${pathname.toLowerCase()}`;
  if (handle.length > MAX_OTHER_PROFILE_HANDLE_LENGTH) return null;
  return { handle, profileUrl: `${REQUIRED_PROTOCOL}//${hostname}${pathname}` };
};

const normalizePlatformUrl = (
  platform: Exclude<MuseSocialPlatformValue, "OTHER">,
  parsedUrl: URL,
): NormalizedMuseSocialProfile | null => {
  if (!isAllowedPlatformHost(platform, parsedUrl.hostname)) return null;
  if (platform === "FACEBOOK") return normalizeFacebookUrl(parsedUrl);
  if (platform === "YOUTUBE") return normalizeYoutubeUrl(parsedUrl);
  const isHandlePrefixRequired = platform === "TIKTOK";
  return normalizeFirstSegmentUrl(platform, parsedUrl, isHandlePrefixRequired);
};

export const normalizeMuseSocialProfile = (
  platform: MuseSocialPlatformValue,
  input: string,
): NormalizedMuseSocialProfile | null => {
  const trimmedInput = input.trim();
  if (trimmedInput === "" || trimmedInput.length > MAX_PROFILE_INPUT_LENGTH) return null;

  if (platform === "OTHER") {
    const parsedUrl = parseHttpsUrl(trimmedInput);
    return parsedUrl ? normalizeOtherUrl(parsedUrl) : null;
  }

  if (!looksLikeUrl(trimmedInput.toLowerCase())) {
    return buildPlatformProfile(platform, trimmedInput);
  }

  const parsedUrl = parseHttpsUrl(trimmedInput);
  return parsedUrl ? normalizePlatformUrl(platform, parsedUrl) : null;
};
