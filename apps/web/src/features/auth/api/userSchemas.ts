import { z } from "zod";

import { CreatorStatus, creatorStatusSchema, userRoleSchema, type UserSession } from "../types";

export const customerUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  handle: z.string().optional(),
  email: z.email(),
  phone: z.string().nullable(),
  avatarUrl: z.url().nullable(),
  role: userRoleSchema,
  isCreator: z.boolean(),
  creatorStatus: creatorStatusSchema,
  hasPassword: z.boolean(),
  hasCrmAccess: z.boolean().optional(),
  crmHomeSubdomain: z.string().nullable().optional(),
  accountSetupRequired: z.boolean().optional(),
});

export const brandUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.email(),
  phone: z.string().nullable(),
  avatarUrl: z.url().nullable(),
  role: userRoleSchema,
  brandId: z.string(),
  hasCrmAccess: z.boolean().optional(),
  crmHomeSubdomain: z.string().nullable().optional(),
});

export const currentUserSchema = z.union([customerUserSchema, brandUserSchema]);

export const brandInviteInfoSchema = z.object({ email: z.email(), brandName: z.string() });
export type BrandInviteInfo = z.infer<typeof brandInviteInfoSchema>;

export const riderInviteInfoSchema = z.object({
  email: z.email(),
  name: z.string(),
  hubName: z.string(),
});
export type RiderInviteInfo = z.infer<typeof riderInviteInfoSchema>;

export const validateTokenResponseSchema = z.object({ valid: z.boolean() });

export const sessionResponseSchema = z.object({
  accessToken: z.string(),
  user: currentUserSchema,
});

export const toUserSession = (
  user: z.infer<typeof customerUserSchema> | z.infer<typeof brandUserSchema>,
): UserSession => {
  return {
    id: user.id,
    name: user.name,
    handle: "handle" in user ? user.handle : undefined,
    email: user.email,
    phone: "phone" in user ? user.phone : null,
    avatarUrl: user.avatarUrl,
    role: user.role,
    isCreator: "isCreator" in user ? user.isCreator : false,
    creatorStatus: "creatorStatus" in user ? user.creatorStatus : CreatorStatus.NONE,
    brandId: "brandId" in user ? user.brandId : undefined,
    hasPassword: "hasPassword" in user ? user.hasPassword : true,
    hasCrmAccess: user.hasCrmAccess ?? false,
    crmHomeSubdomain: user.crmHomeSubdomain ?? null,
    accountSetupRequired: "accountSetupRequired" in user && user.accountSetupRequired === true,
  };
};
