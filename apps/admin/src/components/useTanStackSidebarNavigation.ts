import type { SidebarNavigationAdapter } from "@outfiqe/components";
import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useMemo } from "react";

import { resolveSidebarPathname } from "@/features/crm/upgrade/utils/crmFeature.utils";

const EXACT_MATCH_HREFS = new Set(["/brand", "/crm", "/platform"]);

const isHrefActive = (href: string, pathname: string): boolean => {
  if (href === "/" || EXACT_MATCH_HREFS.has(href)) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
};

export const useTanStackSidebarNavigation = (): SidebarNavigationAdapter => {
  const pathname = useRouterState({
    select: ({ location: { pathname: locationPathname, search } }) =>
      resolveSidebarPathname(locationPathname, "feature" in search ? search.feature : undefined),
  });
  const navigate = useNavigate();
  const router = useRouter();

  return useMemo(
    () => ({
      pathname,
      navigate: (href: string) => navigate({ href }),
      toLinkHref: (href: string) => router.buildLocation({ to: href }).publicHref,
      isActive: isHrefActive,
    }),
    [pathname, navigate, router],
  );
};
