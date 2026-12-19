import { millisecondsInDay, millisecondsInHour, millisecondsInMinute } from "date-fns/constants";

import { TokenPurpose } from "#constants/enums/auth.enum.js";

export const PURPOSE_ERROR_COPY: Record<TokenPurpose, { invalid: string; expired: string }> = {
  [TokenPurpose.EMAIL_VERIFICATION]: {
    invalid: "This verification link is invalid or has expired.",
    expired: "This verification link has expired. Please request a new one.",
  },
  [TokenPurpose.PASSWORD_RESET]: {
    invalid: "This reset link is invalid or has expired.",
    expired: "This reset link has expired. Please request a new one.",
  },
  [TokenPurpose.ACCOUNT_REOPEN]: {
    invalid: "This reopen link is invalid or has expired.",
    expired: "This reopen link is invalid or has expired.",
  },
};

export const REFRESH_TOKEN_RETENTION_DAYS = 30;
export const AUTH_RETENTION_SWEEP_INTERVAL_MS = millisecondsInDay;

const FIFTEEN_MINUTES_MS = 15 * millisecondsInMinute;

export const FORGOT_PASSWORD_WINDOW_MS = FIFTEEN_MINUTES_MS;
export const FORGOT_PASSWORD_MAX_REQUESTS = 3;

export const RESEND_VERIFICATION_WINDOW_MS = FIFTEEN_MINUTES_MS;
export const RESEND_VERIFICATION_MAX_REQUESTS = 3;

export const LOGIN_IP_RATE_LIMIT_WINDOW_MS = FIFTEEN_MINUTES_MS;
export const LOGIN_IP_RATE_LIMIT_MAX_REQUESTS = 100;
export const LOGIN_EMAIL_RATE_LIMIT_WINDOW_MS = FIFTEEN_MINUTES_MS;
export const LOGIN_EMAIL_RATE_LIMIT_MAX_REQUESTS = 10;

export const REGISTER_IP_RATE_LIMIT_WINDOW_MS = millisecondsInHour;
export const REGISTER_IP_RATE_LIMIT_MAX_REQUESTS = 30;

export const REFRESH_IP_RATE_LIMIT_WINDOW_MS = FIFTEEN_MINUTES_MS;
export const REFRESH_IP_RATE_LIMIT_MAX_REQUESTS = 300;

export const RESET_PASSWORD_IP_RATE_LIMIT_WINDOW_MS = FIFTEEN_MINUTES_MS;
export const RESET_PASSWORD_IP_RATE_LIMIT_MAX_REQUESTS = 10;

export const VERIFY_EMAIL_IP_RATE_LIMIT_WINDOW_MS = FIFTEEN_MINUTES_MS;
export const VERIFY_EMAIL_IP_RATE_LIMIT_MAX_REQUESTS = 60;

export const ACCOUNT_SETUP_RATE_LIMIT_WINDOW_MS = FIFTEEN_MINUTES_MS;
export const ACCOUNT_SETUP_RATE_LIMIT_MAX_REQUESTS = 20;
export const CHANGE_PASSWORD_RATE_LIMIT_WINDOW_MS = FIFTEEN_MINUTES_MS;
export const CHANGE_PASSWORD_RATE_LIMIT_MAX_REQUESTS = 10;

export const LOGIN_LOCKOUT_WINDOW_MS = FIFTEEN_MINUTES_MS;
export const LOGIN_LOCKOUT_THRESHOLD = 8;
export const LOGIN_CAPTCHA_CHALLENGE_THRESHOLD = 3;

export const MS_PER_SECOND = 1000;

export const USER_NOT_FOUND_MESSAGE = "User not found.";
export const PASSWORD_BREACHED_MESSAGE =
  "This password has appeared in a data breach. Please choose another.";
export const CAPTCHA_FAILED_MESSAGE = "Please complete the challenge to continue.";
