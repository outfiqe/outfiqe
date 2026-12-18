import { millisecondsInSecond } from "date-fns/constants";
import type { CookieOptions, Request, Response } from "express";

import { IS_DEPLOYED } from "#config/app-env.js";
import { env } from "#config/env.config.js";
import { generateOpaqueToken } from "#lib/opaque-token.utils.js";

const REFRESH_TOKEN_COOKIE_NAME = "refresh_token";
const HAS_SESSION_COOKIE_NAME = "has_session";
export const CSRF_TOKEN_COOKIE_NAME = "csrf_token";
const AUTH_COOKIE_PATH = "/";
const OAUTH_BROWSER_COOKIE_NAME_PREFIX = "oauth_flow_";
const OAUTH_BROWSER_COOKIE_PATH = "/api/auth/oauth";

const baseCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: IS_DEPLOYED,
  sameSite: "lax",
  path: AUTH_COOKIE_PATH,
  domain: env.TENANT_BASE_DOMAIN,
};

const hasSessionCookieOptions: CookieOptions = { ...baseCookieOptions, httpOnly: false };
const csrfTokenCookieOptions: CookieOptions = { ...baseCookieOptions, httpOnly: false };
const oauthBrowserCookieOptions: CookieOptions = {
  ...baseCookieOptions,
  path: OAUTH_BROWSER_COOKIE_PATH,
};

const buildOAuthBrowserCookieName = (state: string): string =>
  `${OAUTH_BROWSER_COOKIE_NAME_PREFIX}${state}`;

export const setRefreshCookie = (res: Response, token: string, ttlSeconds: number): void => {
  const maxAge = ttlSeconds * millisecondsInSecond;
  res.cookie(REFRESH_TOKEN_COOKIE_NAME, token, { ...baseCookieOptions, maxAge });
  res.cookie(HAS_SESSION_COOKIE_NAME, "1", { ...hasSessionCookieOptions, maxAge });
  res.cookie(CSRF_TOKEN_COOKIE_NAME, generateOpaqueToken(), { ...csrfTokenCookieOptions, maxAge });
};

export const clearRefreshCookie = (res: Response): void => {
  res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, baseCookieOptions);
  res.clearCookie(HAS_SESSION_COOKIE_NAME, hasSessionCookieOptions);
  res.clearCookie(CSRF_TOKEN_COOKIE_NAME, csrfTokenCookieOptions);
};

export const getRefreshTokenCookie = (req: Request): string | undefined => {
  const value: unknown = req.cookies?.[REFRESH_TOKEN_COOKIE_NAME];
  return typeof value === "string" ? value : undefined;
};

export const setOAuthBrowserCookie = (
  res: Response,
  state: string,
  browserSecret: string,
  maxAgeMs: number,
): void => {
  res.cookie(buildOAuthBrowserCookieName(state), browserSecret, {
    ...oauthBrowserCookieOptions,
    maxAge: maxAgeMs,
  });
};

export const getOAuthBrowserCookie = (req: Request, state: string): string | undefined => {
  const value: unknown = req.cookies?.[buildOAuthBrowserCookieName(state)];
  return typeof value === "string" ? value : undefined;
};

export const clearOAuthBrowserCookie = (res: Response, state: string): void => {
  res.clearCookie(buildOAuthBrowserCookieName(state), oauthBrowserCookieOptions);
};
