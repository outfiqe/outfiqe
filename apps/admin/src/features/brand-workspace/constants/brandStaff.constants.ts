import { BRAND_PERMISSION } from "./brandPermission.constants";

export const WORKSPACE_READ_PERMISSION_KEY = "org:read";
export const MEMBERS_READ_PERMISSION_KEY = "members:read";

export type BrandPermissionArea = {
  id: string;
  label: string;
  description: string;
  permissionKeys: readonly string[];
};

export type BrandPermissionSection = {
  id: string;
  heading: string;
  note: string | null;
  areas: readonly BrandPermissionArea[];
};

const BRAND_PERMISSION_AREAS: readonly BrandPermissionArea[] = [
  {
    id: "overview",
    label: "Overview",
    description: "See the brand dashboard with sales, orders and stock at a glance.",
    permissionKeys: [BRAND_PERMISSION.OVERVIEW_VIEW],
  },
  {
    id: "products",
    label: "Products",
    description: "Browse the catalogue, and add or edit products, photos and sizes.",
    permissionKeys: [
      BRAND_PERMISSION.PRODUCTS_VIEW,
      BRAND_PERMISSION.PRODUCTS_CREATE,
      BRAND_PERMISSION.PRODUCTS_EDIT,
    ],
  },
  {
    id: "prices",
    label: "Prices",
    description: "Change prices and put products on sale.",
    permissionKeys: [BRAND_PERMISSION.PRICES_MANAGE],
  },
  {
    id: "stock",
    label: "Stock",
    description: "Adjust how many of each item you have in stock.",
    permissionKeys: [BRAND_PERMISSION.STOCK_MANAGE],
  },
  {
    id: "orders",
    label: "Orders",
    description: "See orders, and confirm, pack and hand them over for delivery.",
    permissionKeys: [BRAND_PERMISSION.ORDERS_VIEW, BRAND_PERMISSION.ORDERS_HANDLE],
  },
  {
    id: "returns",
    label: "Returns",
    description: "Review return requests and decide what happens to returned items.",
    permissionKeys: [BRAND_PERMISSION.RETURNS_HANDLE],
  },
  {
    id: "pickup-locations",
    label: "Pickup locations",
    description: "Add and change the places where couriers collect your orders.",
    permissionKeys: [BRAND_PERMISSION.PICKUP_LOCATIONS_MANAGE],
  },
  {
    id: "tag-reviews",
    label: "Tag reviews",
    description: "Approve or reject the product tags members and muses add to their looks.",
    permissionKeys: [BRAND_PERMISSION.TAG_REVIEWS_MANAGE],
  },
  {
    id: "outfit-offers",
    label: "Outfit offers",
    description: "Answer offers to feature your products in outfits.",
    permissionKeys: [BRAND_PERMISSION.OUTFIT_OFFERS_MANAGE],
  },
  {
    id: "earnings",
    label: "Earnings",
    description: "See what the brand has earned and what has been paid out.",
    permissionKeys: [BRAND_PERMISSION.EARNINGS_VIEW],
  },
  {
    id: "activity-log",
    label: "Activity log",
    description: "Read who changed what in the brand, including refused attempts.",
    permissionKeys: [BRAND_PERMISSION.ACTIVITY_LOG_VIEW],
  },
];

const CRM_PERMISSION_AREAS: readonly BrandPermissionArea[] = [
  {
    id: "partners",
    label: "Partners",
    description: "See and manage the creators and businesses you work with.",
    permissionKeys: ["accounts:read", "accounts:write", "accounts:delete"],
  },
  {
    id: "customers",
    label: "Customers",
    description: "See and update the details of people who bought from you.",
    permissionKeys: ["customers:read", "customers:write"],
  },
  {
    id: "contacts",
    label: "Contacts",
    description: "Keep a list of the people you deal with and their details.",
    permissionKeys: ["contacts:read", "contacts:write", "contacts:delete"],
  },
  {
    id: "sales-board",
    label: "Sales board",
    description: "Follow possible deals through your sales stages.",
    permissionKeys: [
      "pipeline:read",
      "pipeline:configure",
      "deals:read",
      "deals:write",
      "deals:delete",
    ],
  },
  {
    id: "tasks-and-activities",
    label: "Tasks and activities",
    description: "Plan follow-ups and record calls, meetings and notes.",
    permissionKeys: ["tasks:read", "tasks:write", "activities:read", "activities:write"],
  },
  {
    id: "support-tickets",
    label: "Support tickets",
    description: "Answer and assign support requests.",
    permissionKeys: ["tickets:read", "tickets:write", "tickets:manage"],
  },
  {
    id: "reports",
    label: "Reports",
    description: "See reports about your customers, sales and team.",
    permissionKeys: ["reports:read"],
  },
  {
    id: "audit-log",
    label: "Audit log",
    description: "See who changed what in the CRM.",
    permissionKeys: ["audit:read"],
  },
  {
    id: "billing",
    label: "Billing",
    description: "See the workspace plan and invoices.",
    permissionKeys: ["billing:read"],
  },
];

export const BRAND_PERMISSION_SECTIONS: readonly BrandPermissionSection[] = [
  { id: "brand", heading: "Brand", note: null, areas: BRAND_PERMISSION_AREAS },
  {
    id: "crm",
    heading: "CRM",
    note: "These pages need the CRM add-on. Add the CRM to open them.",
    areas: CRM_PERMISSION_AREAS,
  },
];

export const ROLE_FORM_AREAS: readonly BrandPermissionArea[] = BRAND_PERMISSION_SECTIONS.flatMap(
  ({ areas }) => areas,
);

export const ROLE_FORM_PERMISSION_KEY_SET: ReadonlySet<string> = new Set(
  ROLE_FORM_AREAS.flatMap(({ permissionKeys }) => permissionKeys),
);

export const REQUIRED_VIEW_PERMISSION_KEY: Readonly<Partial<Record<string, string>>> = {
  "products:create": "products:view",
  "products:edit": "products:view",
  "prices:manage": "products:view",
  "stock:manage": "products:view",
  "orders:handle": "orders:view",
  "accounts:write": "accounts:read",
  "accounts:delete": "accounts:read",
  "customers:write": "customers:read",
  "contacts:write": "contacts:read",
  "contacts:delete": "contacts:read",
  "pipeline:configure": "pipeline:read",
  "deals:read": "pipeline:read",
  "deals:write": "deals:read",
  "deals:delete": "deals:read",
  "tasks:write": "tasks:read",
  "activities:write": "activities:read",
  "tickets:write": "tickets:read",
  "tickets:manage": "tickets:read",
};

export const OWNER_ONLY_CAPABILITIES = [
  "Bank details",
  "Withdrawals",
  "Staff and roles",
  "The brand agreement",
  "Transferring ownership",
] as const;
