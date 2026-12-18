import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";
import type { z } from "zod";

import { serverApiRequest } from "@/shared/lib/serverApiClient";

import { CSRF_COOKIE_NAME, REFRESH_COOKIE_NAME } from "../constants/sessionCookies";
import type { TokenPurpose, UserSession } from "../types";
import {
  type BrandInviteInfo,
  brandInviteInfoSchema,
  type RiderInviteInfo,
  riderInviteInfoSchema,
  sessionResponseSchema,
  toUserSession,
  validateTokenResponseSchema,
} from "./userSchemas";

type ValidateTokenResponse = z.infer<typeof validateTokenResponseSchema>;
type SessionResponse = z.infer<typeof sessionResponseSchema>;

export { getDefaultRouteForUser } from "../utils/getDefaultRoute";

export type ServerSession = { user: UserSession; accessToken: string };

const fetchServerSession = cache(async (): Promise<SessionResponse | null> => {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(REFRESH_COOKIE_NAME)?.value;
  const csrfToken = cookieStore.get(CSRF_COOKIE_NAME)?.value;
  if (!refreshToken || !csrfToken) return null;

  const cookieHeader = [
    `${REFRESH_COOKIE_NAME}=${refreshToken}`,
    `${CSRF_COOKIE_NAME}=${encodeURIComponent(csrfToken)}`,
  ].join("; ");

  try {
    const raw = await serverApiRequest<SessionResponse>("/auth/session", {
      method: "POST",
      cookie: cookieHeader,
      csrfToken,
    });
    return sessionResponseSchema.parse(raw);
  } catch {
    return null;
  }
});

export const hasServerSessionCookie = async (): Promise<boolean> => {
  const cookieStore = await cookies();
  return Boolean(cookieStore.get(REFRESH_COOKIE_NAME)?.value);
};

export const getServerAccessToken = cache(async (): Promise<string | null> => {
  const session = await fetchServerSession();
  return session?.accessToken ?? null;
});

export const getServerSessionWithToken = cache(async (): Promise<ServerSession | null> => {
  const session = await fetchServerSession();
  if (!session) return null;

  return { user: toUserSession(session.user), accessToken: session.accessToken };
});

export const getServerSession = async (): Promise<UserSession | null> => {
  const session = await getServerSessionWithToken();
  return session?.user ?? null;
};

export const getBrandInviteServer = async (token: string): Promise<BrandInviteInfo | null> => {
  try {
    const raw = await serverApiRequest<BrandInviteInfo>(
      `/auth/invite?token=${encodeURIComponent(token)}`,
    );
    return brandInviteInfoSchema.parse(raw);
  } catch {
    return null;
  }
};

export const getRiderInviteServer = async (token: string): Promise<RiderInviteInfo | null> => {
  try {
    const raw = await serverApiRequest<RiderInviteInfo>(
      `/auth/invite/rider?token=${encodeURIComponent(token)}`,
    );
    return riderInviteInfoSchema.parse(raw);
  } catch {
    return null;
  }
};

export const isTokenValidServer = async (
  token: string,
  purpose: TokenPurpose,
): Promise<boolean> => {
  try {
    const raw = await serverApiRequest<ValidateTokenResponse>(
      `/auth/validate-token?token=${encodeURIComponent(token)}&purpose=${purpose}`,
    );
    return validateTokenResponseSchema.parse(raw).valid;
  } catch {
    return false;
  }
};
