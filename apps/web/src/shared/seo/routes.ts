export interface MarketingRoute {
  path: string;
  label: string;
  changeFrequency: "daily" | "weekly" | "monthly" | "yearly";
  priority: number;
  isDraft?: boolean;
}

export const primaryCommerceRoutes: MarketingRoute[] = [
  { path: "/", label: "Home", changeFrequency: "daily", priority: 1 },
  { path: "/shop", label: "Shop all", changeFrequency: "daily", priority: 0.9 },
  { path: "/brands", label: "Brands", changeFrequency: "weekly", priority: 0.8 },
  { path: "/collections", label: "Collections", changeFrequency: "weekly", priority: 0.8 },
  { path: "/explore", label: "Explore looks", changeFrequency: "daily", priority: 0.7 },
  { path: "/leaderboard", label: "Brand leaderboard", changeFrequency: "daily", priority: 0.5 },
  {
    path: "/leaderboard/creators",
    label: "Muse leaderboard",
    changeFrequency: "daily",
    priority: 0.5,
  },
];

export const companyRoutes: MarketingRoute[] = [
  { path: "/about", label: "About Outfiqe", changeFrequency: "monthly", priority: 0.6 },
  { path: "/how-it-works", label: "How Outfiqe works", changeFrequency: "monthly", priority: 0.6 },
  { path: "/contact", label: "Contact us", changeFrequency: "yearly", priority: 0.4 },
];

export const audienceRoutes: MarketingRoute[] = [
  { path: "/earn", label: "Earn while you dress", changeFrequency: "monthly", priority: 0.7 },
  { path: "/for-creators", label: "Become a muse", changeFrequency: "monthly", priority: 0.7 },
  {
    path: "/for-creators/how-commissions-work",
    label: "How commissions work",
    changeFrequency: "monthly",
    priority: 0.5,
  },
  { path: "/for-brands", label: "Sell on Outfiqe", changeFrequency: "monthly", priority: 0.7 },
  { path: "/apply", label: "Apply to list your brand", changeFrequency: "monthly", priority: 0.6 },
];

export const supportRoutes: MarketingRoute[] = [
  { path: "/help", label: "Help centre", changeFrequency: "monthly", priority: 0.6 },
  {
    path: "/help/glossary",
    label: "What our words mean",
    changeFrequency: "monthly",
    priority: 0.5,
  },
  {
    path: "/help/shipping",
    label: "Shipping & delivery guide",
    changeFrequency: "monthly",
    priority: 0.5,
  },
  {
    path: "/help/returns",
    label: "Returns & refunds guide",
    changeFrequency: "monthly",
    priority: 0.5,
  },
  { path: "/size-guide", label: "Size guide", changeFrequency: "monthly", priority: 0.5 },
];

export const legalRoutes: MarketingRoute[] = [
  { path: "/legal/privacy", label: "Privacy policy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/legal/terms", label: "Terms of service", changeFrequency: "yearly", priority: 0.3 },
  {
    path: "/legal/cookies",
    label: "Cookie policy",
    changeFrequency: "yearly",
    priority: 0.2,
    isDraft: true,
  },
  {
    path: "/legal/returns-policy",
    label: "Return & refund policy",
    changeFrequency: "yearly",
    priority: 0.3,
    isDraft: true,
  },
  {
    path: "/legal/shipping-policy",
    label: "Shipping & delivery policy",
    changeFrequency: "yearly",
    priority: 0.3,
    isDraft: true,
  },
  {
    path: "/legal/creator-terms",
    label: "Muse & affiliate terms",
    changeFrequency: "yearly",
    priority: 0.3,
    isDraft: true,
  },
  {
    path: "/legal/brand-terms",
    label: "Seller terms",
    changeFrequency: "yearly",
    priority: 0.3,
    isDraft: true,
  },
  {
    path: "/legal/community-guidelines",
    label: "Community guidelines",
    changeFrequency: "yearly",
    priority: 0.3,
    isDraft: true,
  },
];

export const staticSeoRoutes: MarketingRoute[] = [
  ...primaryCommerceRoutes,
  ...companyRoutes,
  ...audienceRoutes,
  ...supportRoutes,
  ...legalRoutes,
];

export const sitemapSeoRoutes: MarketingRoute[] = staticSeoRoutes.filter((route) => !route.isDraft);

export const crawlerDisallowedPaths = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/reopen-account",
  "/account-closed",
  "/auth/",
  "/dashboard",
  "/profile",
  "/badges",
  "/challenges",
  "/progress",
  "/earnings",
  "/muse/",
  "/wallet",
  "/compliance",
  "/withdraw",
  "/share",
  "/manage-orders",
  "/manage-discounts",
  "/manage-returns",
  "/settings/",
  "/cart",
  "/checkout",
  "/wishlist",
  "/orders",
  "/messages",
  "/payments/",
  "/r/",
  "/api/",
  "/search",
  "/explore/search",
];
