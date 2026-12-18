import { millisecondsInHour, millisecondsInMinute } from "date-fns/constants";

export const BANK_DETAILS_CODE_USER_RATE_LIMIT_MAX_REQUESTS = 5;
export const BANK_DETAILS_CODE_USER_RATE_LIMIT_WINDOW_MS = millisecondsInHour;
export const BANK_DETAILS_CODE_IP_RATE_LIMIT_MAX_REQUESTS = 10;
export const BANK_DETAILS_CODE_IP_RATE_LIMIT_WINDOW_MS = 15 * millisecondsInMinute;
