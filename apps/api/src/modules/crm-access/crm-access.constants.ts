import { RESERVED_TENANT_SUBDOMAINS, TENANT_SUBDOMAIN_REGEX } from "@outfiqe/utils";
import { millisecondsInDay, millisecondsInHour } from "date-fns/constants";

import type { PermissionRecord } from "./crm-access.types.js";

export const PERMISSION_CATALOG: PermissionRecord[] = [
  { key: "org:read", label: "View organization settings", group: "Organization" },
  { key: "org:update", label: "Update organization settings", group: "Organization" },
  {
    key: "org:transfer_ownership",
    label: "Transfer SUPERADMIN ownership",
    group: "Organization",
  },
  { key: "roles:read", label: "View roles", group: "Roles & members" },
  { key: "roles:manage", label: "Create and edit roles", group: "Roles & members" },
  { key: "members:read", label: "View members", group: "Roles & members" },
  { key: "members:invite", label: "Invite members", group: "Roles & members" },
  { key: "members:manage", label: "Manage member roles and access", group: "Roles & members" },
  { key: "billing:read", label: "View billing", group: "Billing" },
  { key: "billing:manage", label: "Manage billing", group: "Billing" },
  { key: "accounts:read", label: "View partners", group: "Partners, customers & contacts" },
  { key: "accounts:write", label: "Edit partners", group: "Partners, customers & contacts" },
  { key: "accounts:delete", label: "Delete partners", group: "Partners, customers & contacts" },
  { key: "customers:read", label: "View customers", group: "Partners, customers & contacts" },
  { key: "customers:write", label: "Edit customers", group: "Partners, customers & contacts" },
  { key: "contacts:read", label: "View contacts", group: "Partners, customers & contacts" },
  { key: "contacts:write", label: "Edit contacts", group: "Partners, customers & contacts" },
  { key: "contacts:delete", label: "Delete contacts", group: "Partners, customers & contacts" },
  { key: "pipeline:read", label: "View the sales board", group: "Sales board & opportunities" },
  { key: "pipeline:configure", label: "Edit sales stages", group: "Sales board & opportunities" },
  { key: "deals:read", label: "View opportunities", group: "Sales board & opportunities" },
  { key: "deals:write", label: "Edit opportunities", group: "Sales board & opportunities" },
  { key: "deals:delete", label: "Delete opportunities", group: "Sales board & opportunities" },
  { key: "tickets:read", label: "View tickets", group: "Support" },
  { key: "tickets:write", label: "Edit tickets", group: "Support" },
  { key: "tickets:manage", label: "Manage ticket assignment", group: "Support" },
  { key: "activities:read", label: "View activities", group: "Activities, tasks & reports" },
  { key: "activities:write", label: "Log activities", group: "Activities, tasks & reports" },
  { key: "tasks:read", label: "View tasks", group: "Activities, tasks & reports" },
  { key: "tasks:write", label: "Edit tasks", group: "Activities, tasks & reports" },
  { key: "reports:read", label: "View reports", group: "Activities, tasks & reports" },
  { key: "audit:read", label: "View the audit log", group: "Audit" },
  {
    key: "platform:access",
    label: "Access Outfiqe's own commerce admin sections",
    group: "Platform",
  },
];

export const SUPERADMIN_ONLY_PERMISSION_KEYS = ["org:transfer_ownership"];

export const TICKET_ASSIGNMENT_PERMISSION_KEYS: readonly string[] = ["tickets:manage"];
export const MEMBER_MANAGEMENT_PERMISSION_KEYS: readonly string[] = ["members:manage"];
export const BILLING_MANAGEMENT_PERMISSION_KEYS: readonly string[] = ["billing:manage"];
export const CRM_ASSIGNMENT_VIEW_PERMISSION_KEYS: readonly string[] = [
  "tasks:read",
  "tickets:read",
];

export const PLATFORM_ACCESS_PERMISSION_KEY = "platform:access";

export const SELECTABLE_ROLE_PERMISSION_KEYS = PERMISSION_CATALOG.map(
  (permission) => permission.key,
).filter(
  (key) => !SUPERADMIN_ONLY_PERMISSION_KEYS.includes(key) && key !== PLATFORM_ACCESS_PERMISSION_KEY,
);

const MEMBER_PERMISSION_KEYS = [
  "org:read",
  "billing:read",
  "accounts:read",
  "accounts:write",
  "customers:read",
  "customers:write",
  "contacts:read",
  "contacts:write",
  "pipeline:read",
  "deals:read",
  "deals:write",
  "tickets:read",
  "tickets:write",
  "activities:read",
  "activities:write",
  "tasks:read",
  "tasks:write",
  "reports:read",
];

export const BUILT_IN_ROLE_NAME = {
  ADMIN: "Admin",
  MEMBER: "Member",
} as const;

type BuiltInRoleName = (typeof BUILT_IN_ROLE_NAME)[keyof typeof BUILT_IN_ROLE_NAME];

export const BUILT_IN_ROLE_PERMISSIONS: Record<BuiltInRoleName, string[]> = {
  [BUILT_IN_ROLE_NAME.ADMIN]: SELECTABLE_ROLE_PERMISSION_KEYS,
  [BUILT_IN_ROLE_NAME.MEMBER]: MEMBER_PERMISSION_KEYS,
};

export const CUSTOM_ROLE_NAME_MIN_LENGTH = 2;
export const CUSTOM_ROLE_NAME_MAX_LENGTH = 50;
export const ORGANIZATION_NAME_MIN_LENGTH = 2;
export const ORGANIZATION_NAME_MAX_LENGTH = 100;

export const SUBDOMAIN_REGEX = TENANT_SUBDOMAIN_REGEX;

export const RESERVED_SUBDOMAINS = RESERVED_TENANT_SUBDOMAINS;

export const CRM_TRIAL_LENGTH_DAYS = 60;

export const BRAND_WORKSPACE_FREE_STAFF_SEATS = 1;

export const WORKSPACE_OWNER_SEAT_COUNT = 1;

export const BRAND_WORKSPACE_FREE_SEAT_LIMIT =
  WORKSPACE_OWNER_SEAT_COUNT + BRAND_WORKSPACE_FREE_STAFF_SEATS;

export const LINKED_BRAND_UNIQUE_TARGET = "linked_brand_id";

export const ORGANIZATION_INVITE_TTL_MS = 7 * millisecondsInDay;

export const OWNERSHIP_TRANSFER_REQUEST_TTL_MS = 7 * millisecondsInDay;

export const CRM_INVITE_RATE_LIMIT_WINDOW_MS = millisecondsInHour;
export const CRM_INVITE_RATE_LIMIT_MAX_REQUESTS = 20;

export const CRM_ORGANIZATION_RATE_LIMIT_WINDOW_MS = millisecondsInHour;
export const CRM_ORGANIZATION_RATE_LIMIT_MAX_REQUESTS = 10;

export const CRM_OWNERSHIP_TRANSFER_RATE_LIMIT_WINDOW_MS = millisecondsInHour;
export const CRM_OWNERSHIP_TRANSFER_RATE_LIMIT_MAX_REQUESTS = 10;

export const CRM_ROLE_RATE_LIMIT_WINDOW_MS = millisecondsInHour;
export const CRM_ROLE_RATE_LIMIT_MAX_REQUESTS = 40;

export const CRM_TRIAL_RATE_LIMIT_WINDOW_MS = millisecondsInHour;
export const CRM_TRIAL_RATE_LIMIT_MAX_REQUESTS = 30;

export const TRIAL_EXPIRY_SWEEP_INTERVAL_MS = millisecondsInHour;
export const TRIAL_EXPIRY_SWEEP_BATCH_SIZE = 50;

export const DEFAULT_ORGANIZATION_PAGE_SIZE = 25;
export const MAX_ORGANIZATION_PAGE_SIZE = 100;
