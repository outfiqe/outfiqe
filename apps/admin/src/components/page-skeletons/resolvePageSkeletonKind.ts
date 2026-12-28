export const PAGE_SKELETON_KIND = {
  DASHBOARD: "dashboard",
  LIST: "list",
  KANBAN: "kanban",
  DETAIL_FORM: "detail-form",
  GENERIC: "generic",
} as const;

export type PageSkeletonKind = (typeof PAGE_SKELETON_KIND)[keyof typeof PAGE_SKELETON_KIND];

const ADMIN_BASE_PATH = "/admin";

const DASHBOARD_PATHS = new Set([
  "/brand",
  "/platform",
  "/platform/metrics",
  "/crm",
  "/crm/reports",
  "/financial-rollup",
  "/financial-rollup/ledger",
  "/gamification",
  "/platform/jobs",
]);

const DASHBOARD_PATH_PATTERNS = [/^\/platform\/metrics\/[^/]+$/];

const KANBAN_PATHS = new Set(["/crm/pipeline"]);

const DETAIL_FORM_PATHS = new Set([
  "/profile",
  "/withdraw-policy",
  "/platform-commission",
  "/platform/nav-access",
  "/crm/billing",
  "/gamification/badges/new",
]);

const DETAIL_FORM_PATH_PATTERNS = [
  /^\/brand\/orders\/[^/]+$/,
  /^\/brand\/products\/[^/]+$/,
  /^\/orders\/(?!refunds$|unavailable-items$)[^/]+$/,
  /^\/compliance\/brands\/[^/]+$/,
  /^\/support\/[^/]+$/,
  /^\/crm\/customers\/[^/]+$/,
  /^\/crm\/partners\/[^/]+$/,
  /^\/crm\/billing\/return\/[^/]+$/,
  /^\/gamification\/badges\/[^/]+\/edit$/,
  /^\/outfit-builds\/[^/]+$/,
  /^\/creators\/[^/]+$/,
  /^\/logistics\/parcels\/[^/]+$/,
  /^\/logistics\/partners\/[^/]+$/,
];

const LIST_PATHS = new Set([
  "/brand/activity",
  "/brand/discounts",
  "/brand/earnings",
  "/brand/orders",
  "/brand/outfit-offers",
  "/brand/pickup-locations",
  "/brand/products",
  "/brand/returns",
  "/brand/size-standards",
  "/brand/staff",
  "/brand/tag-reviews",
  "/announcements",
  "/categories",
  "/collections",
  "/commissions",
  "/compliance",
  "/compliance/acceptances",
  "/compliance/account-closures",
  "/compliance/agreements",
  "/compliance/business-details",
  "/compliance/selling-requirements",
  "/content-browser",
  "/content-reports",
  "/coupons",
  "/creators",
  "/crm/audit",
  "/crm/contacts",
  "/crm/customers",
  "/crm/partners",
  "/crm/roles",
  "/crm/support",
  "/crm/tasks",
  "/delivery-zones",
  "/delivery-zones/coverage-gaps",
  "/delivery-zones/locations",
  "/gamification/badges",
  "/gamification/leaderboards",
  "/gamification/manual-actions",
  "/gamification/xp-levels",
  "/hero-slides",
  "/logistics/alerts",
  "/logistics/bag-tags",
  "/logistics/cod",
  "/logistics/hubs",
  "/logistics/packing",
  "/logistics/parcels",
  "/logistics/partners",
  "/logistics/reliability",
  "/logistics/rider-pay",
  "/logistics/pickup-board",
  "/logistics/riders",
  "/orders",
  "/orders/refunds",
  "/orders/unavailable-items",
  "/organizations",
  "/outfit-builds",
  "/outfit-slot-types",
  "/platform/audit",
  "/platform/brand-applications",
  "/platform/features",
  "/platform/impersonation",
  "/platform/settings",
  "/platform/switches",
  "/product-reviews",
  "/product-types",
  "/products",
  "/support",
  "/tag-reports",
  "/tag-reviews",
  "/tag-reviews/tags",
  "/trending",
  "/users",
  "/withdraw-requests",
]);

export const normalizePathname = (pathname: string): string => {
  const withoutBasePath = pathname.startsWith(ADMIN_BASE_PATH)
    ? pathname.slice(ADMIN_BASE_PATH.length)
    : pathname;
  const withoutTrailingSlash = withoutBasePath.replace(/\/+$/, "");
  return withoutTrailingSlash === "" ? "/" : withoutTrailingSlash;
};

const matchesAnyPattern = (pathname: string, patterns: RegExp[]): boolean =>
  patterns.some((pattern) => pattern.test(pathname));

export const resolvePageSkeletonKind = (pathname: string): PageSkeletonKind => {
  const normalizedPathname = normalizePathname(pathname);

  if (
    DASHBOARD_PATHS.has(normalizedPathname) ||
    matchesAnyPattern(normalizedPathname, DASHBOARD_PATH_PATTERNS)
  ) {
    return PAGE_SKELETON_KIND.DASHBOARD;
  }
  if (KANBAN_PATHS.has(normalizedPathname)) return PAGE_SKELETON_KIND.KANBAN;
  if (
    DETAIL_FORM_PATHS.has(normalizedPathname) ||
    matchesAnyPattern(normalizedPathname, DETAIL_FORM_PATH_PATTERNS)
  ) {
    return PAGE_SKELETON_KIND.DETAIL_FORM;
  }
  if (LIST_PATHS.has(normalizedPathname)) return PAGE_SKELETON_KIND.LIST;
  return PAGE_SKELETON_KIND.GENERIC;
};
