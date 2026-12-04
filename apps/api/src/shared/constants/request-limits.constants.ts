import { millisecondsInDay, millisecondsInHour, millisecondsInMinute } from "date-fns/constants";

export const BYTES_PER_MEGABYTE = 1024 * 1024;

export const AUTHENTICATED_WRITE_LIMIT = {
  NAMESPACE: "authenticated-write",
  WINDOW_MS: millisecondsInMinute,
  MAX_REQUESTS: 200,
} as const;

export const CLICK_TRACKING_LIMIT = {
  WINDOW_MS: millisecondsInMinute,
  MAX_REQUESTS: 120,
} as const;

export const UPLOAD_REQUEST_LIMIT = {
  NAMESPACE: "upload-requests",
  WINDOW_MS: millisecondsInHour,
  MAX_REQUESTS: 120,
} as const;

export const UPLOAD_VOLUME_LIMIT = {
  USER_HOURLY: {
    namespace: "upload-bytes-user-hour",
    windowMs: millisecondsInHour,
    maxBytes: 200 * BYTES_PER_MEGABYTE,
    message: "You've uploaded a lot in the last hour. Please try again later.",
  },
  USER_DAILY: {
    namespace: "upload-bytes-user-day",
    windowMs: millisecondsInDay,
    maxBytes: 600 * BYTES_PER_MEGABYTE,
    message: "You've reached today's upload limit. Please try again tomorrow.",
  },
  NETWORK_DAILY: {
    namespace: "upload-bytes-network-day",
    windowMs: millisecondsInDay,
    maxBytes: 2048 * BYTES_PER_MEGABYTE,
    message: "Uploads from this network have reached today's limit. Please try again tomorrow.",
  },
} as const;

export const UPLOAD_CONCURRENCY_LIMIT = {
  MAX_PER_USER: 3,
  MAX_PER_PROCESS: 10,
  RETRY_AFTER_SECONDS: 5,
} as const;

export const UPLOAD_DISK_RETRY_AFTER_SECONDS = 300;

export const UPLOAD_FORM_LIMIT = {
  fields: 5,
  fieldSize: 1024,
} as const;

export const UPLOAD_ERROR = {
  LIMIT_REACHED: {
    code: "UPLOAD_LIMIT_REACHED",
    message: "You've uploaded too many times in the last hour. Please try again later.",
  },
  ALREADY_IN_PROGRESS: {
    code: "UPLOAD_LIMIT_REACHED",
    message: "Your other uploads are still in progress. Please try again once they finish.",
  },
  BUSY: {
    code: "UPLOADS_BUSY",
    message: "Many photos are uploading right now. Please try again in a few seconds.",
  },
  PAUSED: {
    code: "UPLOADS_UNAVAILABLE",
    message: "Photo uploads are paused for the moment. Please try again later.",
  },
} as const;
