import { isPathWithin } from "@/lib/isPathWithin";

import type { AdminUser } from "../api/authSchemas";

type AdminAppVisitor = Pick<AdminUser, "role" | "hasPlatformAccess" | "hasCrmAccess">;

const ROLES_WITH_ADMIN_APP: readonly AdminUser["role"][] = ["ADMIN", "BRAND_OWNER", "TENANT_STAFF"];
const ACCEPT_INVITE_PATH = "/admin/crm/invites/accept";

export const canOpenAdminApp = (
  { role, hasPlatformAccess, hasCrmAccess }: AdminAppVisitor,
  pathname: string,
): boolean =>
  hasPlatformAccess ||
  hasCrmAccess === true ||
  ROLES_WITH_ADMIN_APP.includes(role) ||
  isPathWithin(pathname, ACCEPT_INVITE_PATH);
