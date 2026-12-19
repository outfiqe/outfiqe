import { z } from "zod";

import { apiClient } from "@/shared/lib/apiClient";

import type { LoginInput } from "../login/schemas/login.schema";
import type { ChangePasswordInput } from "../password/schemas/changePassword.schema";
import type { ForgotPasswordInput } from "../password/schemas/forgotPassword.schema";
import type { ResetPasswordInput } from "../password/schemas/resetPassword.schema";
import type { BrandRegisterInput } from "../registration/schemas/brandRegister.schema";
import type { RegisterInput } from "../registration/schemas/register.schema";
import type { RiderRegisterInput } from "../registration/schemas/riderRegister.schema";
import type { TokenPurpose, UserSession } from "../types";
import type { BrandInviteInfo } from "./userSchemas";
import {
  brandInviteInfoSchema,
  brandUserSchema,
  currentUserSchema,
  customerUserSchema,
  toUserSession,
  validateTokenResponseSchema,
} from "./userSchemas";

const registerResponseSchema = z.object({ userId: z.string() });
const loginResponseSchema = z.object({ accessToken: z.string(), user: customerUserSchema });
const brandLoginResponseSchema = z.object({ accessToken: z.string(), user: brandUserSchema });
const sessionResponseSchema = z.object({ accessToken: z.string(), user: currentUserSchema });

export type RegisterResponse = z.infer<typeof registerResponseSchema>;
export type LoginResponse = { accessToken: string; user: UserSession };
export type SessionResponse = { accessToken: string; user: UserSession };
export type { BrandInviteInfo };
export type AccountSetupInput = {
  name: string;
  handle: string;
  acceptedPolicyVersionIds: string[];
};
export type MessageResponse = { message: string };

type LoginApiResponse = z.infer<typeof loginResponseSchema>;
type BrandLoginApiResponse = z.infer<typeof brandLoginResponseSchema>;
type CurrentUser = z.infer<typeof currentUserSchema>;
type ValidateTokenResponse = z.infer<typeof validateTokenResponseSchema>;

export const authApi = {
  async register(input: RegisterInput): Promise<RegisterResponse> {
    const res = await apiClient.post<RegisterResponse>("/auth/register", input);
    return registerResponseSchema.parse(res.data);
  },

  async registerBrand(input: BrandRegisterInput): Promise<LoginResponse> {
    const res = await apiClient.post<BrandLoginApiResponse>("/auth/register/brand", input);
    const { accessToken, user } = brandLoginResponseSchema.parse(res.data);
    return { accessToken, user: toUserSession(user) };
  },

  async registerRider(input: RiderRegisterInput): Promise<LoginResponse> {
    const res = await apiClient.post<LoginApiResponse>("/auth/register/rider", input);
    const { accessToken, user } = loginResponseSchema.parse(res.data);
    return { accessToken, user: toUserSession(user) };
  },

  async login(input: LoginInput): Promise<LoginResponse> {
    const res = await apiClient.post<LoginApiResponse>("/auth/login", input);
    const { accessToken, user } = loginResponseSchema.parse(res.data);
    return { accessToken, user: toUserSession(user) };
  },

  async logout(): Promise<void> {
    await apiClient.post("/auth/logout");
  },

  async session(): Promise<SessionResponse> {
    const res = await apiClient.post<unknown>("/auth/session", undefined, { skipAuthRetry: true });
    const { accessToken, user } = sessionResponseSchema.parse(res.data);
    return { accessToken, user: toUserSession(user) };
  },

  async getCurrentUser(): Promise<UserSession> {
    const res = await apiClient.get<CurrentUser>("/auth/me");
    return toUserSession(currentUserSchema.parse(res.data));
  },

  async completeAccountSetup(input: AccountSetupInput): Promise<SessionResponse> {
    const res = await apiClient.post<unknown>("/auth/account-setup", input);
    const { accessToken, user } = sessionResponseSchema.parse(res.data);
    return { accessToken, user: toUserSession(user) };
  },

  async forgotPassword(input: ForgotPasswordInput): Promise<MessageResponse> {
    const res = await apiClient.post<null>("/auth/forgot-password", input);
    return { message: res.message };
  },

  async resetPassword(input: ResetPasswordInput): Promise<MessageResponse> {
    const res = await apiClient.post<null>("/auth/reset-password", input);
    return { message: res.message };
  },

  async changePassword(input: ChangePasswordInput): Promise<MessageResponse> {
    const res = await apiClient.post<null>("/auth/change-password", input);
    return { message: res.message };
  },

  async verifyEmail(token: string): Promise<MessageResponse> {
    const res = await apiClient.post<null>("/auth/verify-email", { token });
    return { message: res.message };
  },

  async resendVerification(email: string): Promise<MessageResponse> {
    const res = await apiClient.post<null>("/auth/resend-verification", { email });
    return { message: res.message };
  },

  async getBrandInvite(token: string): Promise<BrandInviteInfo> {
    const res = await apiClient.get<BrandInviteInfo>(
      `/auth/invite?token=${encodeURIComponent(token)}`,
    );
    return brandInviteInfoSchema.parse(res.data);
  },

  async validateToken(token: string, purpose: TokenPurpose): Promise<boolean> {
    const res = await apiClient.get<ValidateTokenResponse>(
      `/auth/validate-token?token=${encodeURIComponent(token)}&purpose=${purpose}`,
    );
    return validateTokenResponseSchema.parse(res.data).valid;
  },
};
