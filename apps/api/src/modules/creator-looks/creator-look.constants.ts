import { millisecondsInDay, millisecondsInHour, millisecondsInMinute } from "date-fns/constants";

import { HTTP_STATUS } from "#constants/http.constants.js";

export const HOUR_MS = millisecondsInHour;

export const VALIDATION_STATUS = HTTP_STATUS.UNPROCESSABLE_ENTITY;

export const PHOTO_SHAPE_TOLERANCE = 0.02;

export const TRENDING_AGGREGATION_INTERVAL_MS = 15 * millisecondsInMinute;
export const TRENDING_SCORING_INTERVAL_MS = 30 * millisecondsInMinute;

export const TREND_METRIC_RETENTION_DAYS = 14;
export const TREND_BASELINE_WINDOW_DAYS = 14;
export const TREND_RECENT_METRICS_WINDOW_DAYS = 7;
export const TREND_RECENT_METRICS_WINDOW_HOURS = TREND_RECENT_METRICS_WINDOW_DAYS * 24;
export const TREND_MIN_BUCKETS_FOR_OWN_BASELINE = 4;
export const TREND_BASELINE_WINDOW_HOURS = 6;

export const TREND_CURRENT_WINDOW_START_HOURS = 0;
export const TREND_CURRENT_WINDOW_END_HOURS = 6;
export const TREND_PREVIOUS_WINDOW_START_HOURS = 6;
export const TREND_PREVIOUS_WINDOW_END_HOURS = 12;

export const TREND_SIGNAL_WEIGHTS = {
  likes: 1.5,
  comments: 3.0,
  saves: 3.0,
  tagClicks: 2.0,
} as const;

export const TREND_DECAY_HALF_LIFE_HOURS = 20;
export const TREND_SMOOTHING = 2;
export const TREND_MOMENTUM_CAP = 8;

export const TREND_FRESHNESS_WINDOW_MS = 3 * millisecondsInDay;
export const TREND_FRESHNESS_MULTIPLIER = 1.15;

export const TRENDING_HYBRID_MIN_SCORED_POOL_SIZE = 20;
export const RECENT_LOOKS_MIN_POOL_SIZE = 20;
export const OLDER_LOOKS_FALLBACK_LIMIT = 60;
export const TRENDING_SCORE_RECOMPUTE_LOCK_TTL_MS = 30_000;

export const FOR_YOU_ENGAGEMENT_LOOKBACK_DAYS = 60;
export const FOR_YOU_FOLLOW_BOOST = 0.6;
export const FOR_YOU_ENGAGED_CREATOR_BOOST = 0.3;
export const FOR_YOU_HASHTAG_BOOST_PER_MATCH = 0.1;
export const FOR_YOU_HASHTAG_MATCH_WEIGHT_CAP = 5;
export const FOR_YOU_HASHTAG_BOOST_CAP = 0.4;
export const FOR_YOU_MAX_PER_CREATOR = 3;

export const FOR_YOU_FOLLOWED_RECENCY_WINDOW_DAYS = 7;
export const FOR_YOU_FOLLOWED_MAX_INJECTED = 20;
export const FOR_YOU_FOLLOWED_SLOT_INTERVAL = 5;
export const FOR_YOU_ANONYMOUS_TRENDING_BOOST = 0.3;
export const FOR_YOU_LEGACY_POSITION_DECAY = 0.97;

export const TAG_TREND_AGGREGATION_INTERVAL_MS = 15 * millisecondsInMinute;
export const TAG_TREND_SCORING_INTERVAL_MS = 30 * millisecondsInMinute;

export const TAG_TREND_METRIC_RETENTION_DAYS = 14;
export const TAG_TREND_BASELINE_WINDOW_DAYS = 14;
export const TAG_TREND_RECENT_METRICS_WINDOW_DAYS = 7;
export const TAG_TREND_RECENT_METRICS_WINDOW_HOURS = TAG_TREND_RECENT_METRICS_WINDOW_DAYS * 24;
export const TAG_TREND_MIN_BUCKETS_FOR_OWN_BASELINE = 4;
export const TAG_TREND_BASELINE_WINDOW_HOURS = 6;

export const TAG_TREND_CURRENT_WINDOW_START_HOURS = 0;
export const TAG_TREND_CURRENT_WINDOW_END_HOURS = 6;
export const TAG_TREND_PREVIOUS_WINDOW_START_HOURS = 6;
export const TAG_TREND_PREVIOUS_WINDOW_END_HOURS = 12;

export const TAG_TREND_SIGNAL_WEIGHT = 1;
export const TAG_TREND_DECAY_HALF_LIFE_HOURS = 20;
export const TAG_TREND_SMOOTHING = 2;
export const TAG_TREND_MOMENTUM_CAP = 8;

export const TAG_TRENDING_LIMIT = 15;
export const TAG_TREND_SCORE_RECOMPUTE_LOCK_TTL_MS = 30_000;

export const AUTOCOMPLETE_LIMIT = 4;

export const VIEW_RATE_LIMIT_WINDOW_MS = millisecondsInMinute;
export const VIEW_RATE_LIMIT_MAX_REQUESTS = 60;

export const COMMENT_RATE_LIMIT_WINDOW_MS = millisecondsInMinute;
export const COMMENT_RATE_LIMIT_MAX_REQUESTS = 20;

export const UNAVAILABLE_COMMENT_BODY = "This chime is unavailable.";
export const COMMENT_REPLY_PREVIEW_COUNT = 2;

export const MAX_TAG_RE_REQUESTS = 3;

export const NEW_ACCOUNT_AGE_DAYS = 7;
export const DUPLICATE_IMAGE_MAX_HAMMING_DISTANCE = 6;
export const DUPLICATE_IMAGE_LOOKBACK_DAYS = 180;
export const DISCOVERY_PROMOTION_INTERVAL_MS = millisecondsInHour;
export const DISCOVERY_PROMOTION_BATCH_SIZE = 500;
export const POSTING_QUOTA_WINDOW_MS = millisecondsInDay;
export const NEW_ACCOUNT_POSTS_PER_WINDOW = 3;
export const MEMBER_POSTS_PER_WINDOW = 10;
export const MUSE_POSTS_PER_WINDOW = 20;

export const CREATE_RATE_LIMIT_WINDOW_MS = millisecondsInMinute;
export const CREATE_RATE_LIMIT_MAX_REQUESTS = 10;
