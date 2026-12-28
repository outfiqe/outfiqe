import type { UserRole } from "@outfiqe/types";
import { z } from "zod";

const userRoleValues = [
  "CUSTOMER",
  "BRAND_OWNER",
  "ADMIN",
  "TENANT_STAFF",
  "RIDER",
] satisfies UserRole[];
export const userRoleSchema = z.enum(userRoleValues);

export const adminUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.email(),
  avatarUrl: z.url().nullable(),
  role: userRoleSchema,
  hasPlatformAccess: z.boolean(),
  hasCrmAccess: z.boolean().optional(),
  isCoFounder: z.boolean(),
  hiddenPlatformNavKeys: z.array(z.string()),
  platformPermissionKeys: z.array(z.string()).default([]),
  crmHomeSubdomain: z.string().nullable().default(null),
});
export type AdminUser = z.infer<typeof adminUserSchema>;

export const updateProfileInputSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    avatarUrl: z.url().nullable(),
  })
  .partial();
export type UpdateProfileInput = z.infer<typeof updateProfileInputSchema>;

export const updateProfileResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.email(),
  avatarUrl: z.url().nullable(),
});
export type UpdateProfileResult = z.infer<typeof updateProfileResponseSchema>;

export const changePasswordInputSchema = z.object({
  currentPassword: z.string(),
  newPassword: z.string(),
  confirmNewPassword: z.string(),
});
export type ChangePasswordInput = z.infer<typeof changePasswordInputSchema>;

export const loginResponseSchema = z.object({
  accessToken: z.string(),
  user: adminUserSchema,
});

export const refreshResponseSchema = z.object({ accessToken: z.string() });

export const adminInviteInfoSchema = z.object({ email: z.email(), name: z.string() });
export type AdminInviteInfo = z.infer<typeof adminInviteInfoSchema>;

export const crmInviteInfoSchema = z.object({
  email: z.email(),
  organizationName: z.string(),
  roleName: z.string(),
  requiresRegistration: z.boolean(),
});
export type CrmInviteInfo = z.infer<typeof crmInviteInfoSchema>;
