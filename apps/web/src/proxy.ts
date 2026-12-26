import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { GUEST_HOME_PATH } from "@/features/landing/constants/guestHome";
import { shouldServeGuestHome } from "@/features/landing/utils/guestHomeRequest";
import { getPublicApiOrigin } from "@/shared/lib/apiOrigin";
import { buildContentSecurityPolicy } from "@/shared/lib/contentSecurityPolicy";

const DYNAMIC_POLICY_PATH_PREFIXES = [
  "/shop",
  "/product",
  "/creator",
  "/brand",
  "/profile",
  "/messages",
  "/settings",
  "/overview",
  "/badges",
  "/challenges",
  "/earnings",
  "/muse",
  "/progress",
  "/wallet",
  "/compliance",
  "/withdraw",
  "/products",
  "/manage-orders",
  "/manage-discounts",
  "/manage-returns",
  "/pickup-locations",
  "/print",
  "/rider",
  "/orders",
  "/dashboard",
  "/login",
  "/register",
  "/reset-password",
  "/forgot-password",
  "/verify-email",
  "/reopen-account",
  "/account-closed",
  "/auth",
  "/checkout",
  "/apply",
  "/payments",
  "/support",
  "/share",
  "/r",
  "/internal",
];

const needsDynamicPolicy = (pathname: string): boolean =>
  pathname === "/" ||
  DYNAMIC_POLICY_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

export const proxy = (request: NextRequest) => {
  const servesGuestHome = shouldServeGuestHome(request);
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const isProduction = process.env.NODE_ENV === "production";
  const apiOrigin = getPublicApiOrigin();
  const contentSecurityPolicy = buildContentSecurityPolicy({
    nonce,
    isDev,
    isProduction,
    apiOrigin,
    renderMode:
      !servesGuestHome && needsDynamicPolicy(request.nextUrl.pathname) ? "dynamic" : "static",
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", contentSecurityPolicy);
  const forwardedRequest = { request: { headers: requestHeaders } };

  const response = servesGuestHome
    ? NextResponse.rewrite(new URL(GUEST_HOME_PATH, request.url), forwardedRequest)
    : NextResponse.next(forwardedRequest);
  response.headers.set("Content-Security-Policy", contentSecurityPolicy);

  return response;
};

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico|healthz|a7x).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
