"use client";

import { HeaderBar, useHeaderCondense } from "@outfiqe/components";
import { CheriqIcon, ThemeToggle } from "@outfiqe/design-system";
import { ChevronDown, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { useAuth } from "@/features/auth";
import { useCart } from "@/features/cart";
import { SiteNotificationBell } from "@/features/notifications";
import { ExploreSearchBox, ProductSearchBox } from "@/features/search";
import { cn } from "@/shared/lib/cn";
import { isExploreRoute } from "@/shared/lib/exploreMode";

import { AccountMenu } from "./AccountMenu";
import { Logo } from "./Logo";
import { MobileNav } from "./MobileNav";
import { ShopExploreToggle } from "./ShopExploreToggle";
import { LEADERBOARD_LINKS } from "./siteNav.constants";

const SHOP_LINKS = [
  { label: "Brands", href: "/brands" },
  { label: "Thrift", href: "/shop?thrift=true" },
];

const SEARCH_FORM_CLASS =
  "flex min-w-0 flex-1 items-center gap-2 rounded-full px-4 py-2.5 " +
  "transition-all duration-300 lg:max-w-md " +
  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring";

const SEARCH_COLOR_CLASS = "bg-muted text-muted-foreground";
const SEARCH_COLOR_OVER_HERO_CLASS = "bg-background/60 text-foreground";

type SiteHeaderProps = {
  isOverHero?: boolean;
};

export const SiteHeader = ({ isOverHero = false }: SiteHeaderProps) => {
  const pathname = usePathname();
  const isCondensed = useHeaderCondense();
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const { isShopper } = useAuth();
  const { data: cart } = useCart();
  const cartCount = cart?.itemCount ?? 0;
  const searchFormClass = cn(
    SEARCH_FORM_CLASS,
    isOverHero ? SEARCH_COLOR_OVER_HERO_CLASS : SEARCH_COLOR_CLASS,
  );
  const navLinkColorClass = isOverHero
    ? "text-foreground hover:text-primary-strong"
    : "text-muted-foreground hover:text-foreground";

  return (
    <HeaderBar condensed={isCondensed} floating={isOverHero}>
      <Logo
        wordmarkClassName="hidden sm:inline"
        className={cn(
          "shrink-0 origin-left transition-transform duration-300",
          isCondensed && "scale-90",
        )}
      />

      <ShopExploreToggle size="header" className="hidden shrink-0 lg:flex" />

      {isExploreRoute(pathname) ? (
        <ExploreSearchBox placeholder="Search muses & drops" formClassName={searchFormClass} />
      ) : (
        <ProductSearchBox
          placeholder="Search fashion, brands & categories"
          formClassName={searchFormClass}
        />
      )}

      {!isCondensed && (
        <nav className="hidden min-w-0 shrink items-center gap-x-4 lg:flex">
          <div className="flex min-w-0 shrink items-center gap-x-4 overflow-x-auto [scrollbar-width:none]">
            {SHOP_LINKS.map(({ href, label }) => (
              <Link
                key={label}
                href={href}
                className={cn(
                  "shrink-0 whitespace-nowrap text-sm transition-colors",
                  navLinkColorClass,
                )}
              >
                {label}
              </Link>
            ))}
          </div>

          <div
            className="relative shrink-0"
            onMouseEnter={() => setLeaderboardOpen(true)}
            onMouseLeave={() => setLeaderboardOpen(false)}
          >
            <button
              type="button"
              className={cn(
                "flex items-center gap-1 whitespace-nowrap text-sm transition-colors",
                navLinkColorClass,
              )}
            >
              Leaderboard
              <ChevronDown
                className={cn(
                  "size-3.5 transition-transform duration-150",
                  leaderboardOpen && "rotate-180",
                )}
              />
            </button>

            <div
              className={cn(
                "absolute left-1/2 top-full z-20 w-48 -translate-x-1/2 pt-2 transition-all duration-150",
                leaderboardOpen
                  ? "visible translate-y-0 opacity-100"
                  : "invisible -translate-y-1 opacity-0",
              )}
            >
              <div className="rounded-xl border border-border bg-card p-2 shadow-lg">
                {LEADERBOARD_LINKS.map(({ href, label }) => (
                  <Link
                    key={label}
                    href={href}
                    prefetch={false}
                    className="block rounded-lg px-3 py-2 text-sm text-foreground hover:bg-muted"
                  >
                    {label}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </nav>
      )}

      <div className="ml-auto flex shrink-0 items-center gap-1">
        <Link
          href="/wishlist"
          aria-label="Your stash"
          className="hidden size-9 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted lg:flex"
        >
          <CheriqIcon className="size-[18px]" />
        </Link>

        {isShopper && (
          <Link
            href="/cart"
            aria-label="Bag"
            className="relative hidden size-9 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted lg:flex"
          >
            <ShoppingBag className="size-[18px]" />
            {cartCount > 0 && (
              <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                {cartCount}
              </span>
            )}
          </Link>
        )}

        <SiteNotificationBell />
        <ThemeToggle className="hidden lg:inline-flex" />
        <AccountMenu />
        <MobileNav />
      </div>
    </HeaderBar>
  );
};
