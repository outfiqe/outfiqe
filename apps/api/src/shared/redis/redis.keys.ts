import type { EmailedCodePurpose } from "#constants/enums/emailed-code.enum.js";
import type { LeaderboardCategory } from "#constants/leaderboard.constants.js";
import type { CreatorLeaderboardCategory } from "#generated/prisma/enums.js";

export const redisKeys = {
  rateLimit: (namespace: string, identifier: string) => `ratelimit:${namespace}:${identifier}`,
  cache: (namespace: string, identifier = "all") => `cache:${namespace}:${identifier}`,
  stream: (event: string) => `stream:${event}`,
  lock: (name: string) => `lock:${name}`,
  loginLockout: (email: string) => `auth:login-lockout:${email}`,
  suspendedUser: (userId: string) => `suspension:user:${userId}`,
  closedAccount: (userId: string) => `closure:user:${userId}`,
  emailedCode: (purpose: EmailedCodePurpose, userId: string) => `emailed-code:${purpose}:${userId}`,
  emailedCodeAttempts: (purpose: EmailedCodePurpose, userId: string) =>
    `emailed-code:attempts:${purpose}:${userId}`,
  emailedCodeCooldown: (purpose: EmailedCodePurpose, userId: string) =>
    `emailed-code:cooldown:${purpose}:${userId}`,
  oauthState: (state: string) => `auth:oauth-state:${state}`,
  oauthLinkPending: (linkToken: string) => `auth:oauth-link-pending:${linkToken}`,
  impersonationExchangeCode: (code: string) => `impersonation:exchange:${code}`,
  leaderboard: (category: LeaderboardCategory, week: string) =>
    `leaderboard:brand:${category}:${week}`,
  leaderboardComputed: (category: LeaderboardCategory, week: string) =>
    `leaderboard:brand:computed:${category}:${week}`,
  creatorLeaderboard: (category: CreatorLeaderboardCategory, week: string) =>
    `leaderboard:creator:${category}:${week}`,
  creatorLeaderboardComputed: (category: CreatorLeaderboardCategory, week: string) =>
    `leaderboard:creator:computed:${category}:${week}`,
};

export const CACHE_TTL = {
  CATEGORIES_PUBLIC: 300,
  PRODUCT_TYPES_PUBLIC: 300,
  HERO_SLIDES_PUBLIC: 300,
  TRENDING_TAGS: 600,
  EXPLORE_TRENDING_SNAPSHOT: 1200,
  EXPLORE_TRENDING_SCORE: 2400,
  EXPLORE_TRENDING_SCORE_EMPTY: 90,
  EXPLORE_FOR_YOU_STABLE_RANKING: 240,
  DELIVERY_ZONES_PUBLIC: 300,
  PRODUCT_TRENDING: 2400,
  PRODUCT_TRENDING_EMPTY: 90,
  PRODUCT_TRENDING_SNAPSHOT: 1200,
  PRODUCT_SALE: 1800,
  PRODUCT_SALE_EMPTY: 90,
  PRODUCT_SALE_SNAPSHOT: 1200,
  TAG_TREND_SCORE: 2400,
  TAG_TREND_SCORE_EMPTY: 90,
  PRODUCT_AUTOCOMPLETE: 120,
  CREATOR_AUTOCOMPLETE: 120,
  LOOK_AUTOCOMPLETE: 120,
  CREATOR_MOMENTUM_SCORE: 2400,
  SUGGESTED_CREATORS_SNAPSHOT: 1200,
  NEPAL_BANKS_PUBLIC: 3600,
  MUSE_ELIGIBILITY_METRICS: 600,
} as const;

export const CREATOR_MOMENTUM_SCORE_CACHE_KEY = redisKeys.cache("creator-momentum-score", "global");
