import { z } from "zod";

import { TokenPurpose } from "#constants/enums/auth.enum.js";
import { handleField } from "#lib/handle.schemas.js";
import { phoneSchema } from "#lib/phone.utils.js";
import { acceptedPolicyVersionIdsSchema } from "#modules/policies/policy.schemas.js";

const NAME_MIN = 2;
const NAME_MAX = 100;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;

const passwordField = z.string().min(PASSWORD_MIN).max(PASSWORD_MAX);

const acceptedPolicyVersionIds = acceptedPolicyVersionIdsSchema.optional();

const passwordsMatch = (passwordFields: { password: string; confirmPassword: string }) =>
  passwordFields.password === passwordFields.confirmPassword;

const CONFIRM_PASSWORD_ISSUE = {
  message: "Passwords do not match",
  path: ["confirmPassword"],
};

export const registerSchema = z
  .object({
    name: z.string().min(NAME_MIN).max(NAME_MAX),
    email: z.email(),
    phone: phoneSchema,
    password: passwordField,
    confirmPassword: z.string(),
    captchaToken: z.string().min(1).optional(),
    acceptedPolicyVersionIds,
  })
  .refine(passwordsMatch, CONFIRM_PASSWORD_ISSUE);

export const verifyEmailSchema = z.object({
  token: z.string().min(1),
});

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
  captchaToken: z.string().min(1).optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.email(),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().min(1),
    password: passwordField,
    confirmPassword: z.string(),
  })
  .refine(passwordsMatch, CONFIRM_PASSWORD_ISSUE);

export const accountSetupSchema = z.object({
  name: z.string().trim().min(1).max(NAME_MAX),
  handle: handleField,
  acceptedPolicyVersionIds: acceptedPolicyVersionIdsSchema.min(1),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: passwordField,
    confirmNewPassword: z.string(),
  })
  .refine((fields) => fields.newPassword === fields.confirmNewPassword, {
    message: "Passwords do not match",
    path: ["confirmNewPassword"],
  });

export const registerBrandSchema = z
  .object({
    inviteToken: z.string().min(1),
    acceptedPolicyVersionIds,
    name: z.string().min(NAME_MIN).max(NAME_MAX),
    phone: phoneSchema,
    password: passwordField,
    confirmPassword: z.string(),
  })
  .refine(passwordsMatch, CONFIRM_PASSWORD_ISSUE);

export const brandInviteQuerySchema = z.object({
  token: z.string().min(1),
});

export const registerAdminSchema = z
  .object({
    inviteToken: z.string().min(1),
    acceptedPolicyVersionIds,
    phone: phoneSchema,
    password: passwordField,
    confirmPassword: z.string(),
  })
  .refine(passwordsMatch, CONFIRM_PASSWORD_ISSUE);

export const adminInviteQuerySchema = z.object({
  token: z.string().min(1),
});

export const crmInviteQuerySchema = z.object({
  token: z.string().min(1),
});

export const riderInviteQuerySchema = z.object({
  token: z.string().min(1),
});

export const registerRiderSchema = z
  .object({
    inviteToken: z.string().min(1),
    acceptedPolicyVersionIds,
    phone: phoneSchema,
    password: passwordField,
    confirmPassword: z.string(),
  })
  .refine(passwordsMatch, CONFIRM_PASSWORD_ISSUE);

export const registerCrmInviteSchema = z
  .object({
    inviteToken: z.string().min(1),
    acceptedPolicyVersionIds,
    name: z.string().min(NAME_MIN).max(NAME_MAX),
    phone: phoneSchema,
    password: passwordField,
    confirmPassword: z.string(),
  })
  .refine(passwordsMatch, CONFIRM_PASSWORD_ISSUE);

export const validateTokenQuerySchema = z.object({
  token: z.string().min(1),
  purpose: z.enum([TokenPurpose.EMAIL_VERIFICATION, TokenPurpose.PASSWORD_RESET]),
});

export const resendVerificationSchema = z.object({
  email: z.email(),
});

export type RegisterBody = z.infer<typeof registerSchema>;
export type VerifyEmailBody = z.infer<typeof verifyEmailSchema>;
export type LoginBody = z.infer<typeof loginSchema>;
export type ForgotPasswordBody = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordBody = z.infer<typeof resetPasswordSchema>;
export type AccountSetupBody = z.infer<typeof accountSetupSchema>;
export type ChangePasswordBody = z.infer<typeof changePasswordSchema>;
export type RegisterBrandBody = z.infer<typeof registerBrandSchema>;
export type BrandInviteQuery = z.infer<typeof brandInviteQuerySchema>;
export type RegisterAdminBody = z.infer<typeof registerAdminSchema>;
export type AdminInviteQuery = z.infer<typeof adminInviteQuerySchema>;
export type CrmInviteQuery = z.infer<typeof crmInviteQuerySchema>;
export type RegisterCrmInviteBody = z.infer<typeof registerCrmInviteSchema>;
export type RiderInviteQuery = z.infer<typeof riderInviteQuerySchema>;
export type RegisterRiderBody = z.infer<typeof registerRiderSchema>;
export type ValidateTokenQuery = z.infer<typeof validateTokenQuerySchema>;
export type ResendVerificationBody = z.infer<typeof resendVerificationSchema>;
