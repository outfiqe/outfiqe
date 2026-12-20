import type { Request, Response } from "express";

import { TokenPurpose } from "#constants/enums/auth.enum.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { CrmAuditAction } from "#generated/prisma/enums.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { clearRefreshCookie, getRefreshTokenCookie, setRefreshCookie } from "#lib/cookie.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";
import { AUDIT_TARGET_TYPE } from "#modules/crm-audit/crm-audit.constants.js";
import { crmAudit } from "#modules/crm-audit/crm-audit.service.js";
import { policyErrors } from "#modules/policies/policy.errors.js";
import type { AccountCreationAcceptance } from "#modules/policies/policy.types.js";
import { toAcceptanceRequestContext } from "#modules/policies/policy.utils.js";

import type {
  AccountSetupBody,
  AdminInviteQuery,
  BrandInviteQuery,
  ChangePasswordBody,
  CrmInviteQuery,
  ForgotPasswordBody,
  LoginBody,
  RegisterAdminBody,
  RegisterBody,
  RegisterBrandBody,
  RegisterCrmInviteBody,
  RegisterRiderBody,
  ResendVerificationBody,
  ResetPasswordBody,
  RiderInviteQuery,
  ValidateTokenQuery,
  VerifyEmailBody,
} from "./auth.schemas.js";
import { authService } from "./auth.service.js";

const QUERY_PURPOSE_TO_TOKEN_PURPOSE: Record<ValidateTokenQuery["purpose"], TokenPurpose> = {
  "email-verification": TokenPurpose.EMAIL_VERIFICATION,
  "password-reset": TokenPurpose.PASSWORD_RESET,
};

const toAccountCreationAcceptance = (
  req: Request,
  acceptedPolicyVersionIds: string[] | undefined,
): AccountCreationAcceptance => ({
  ...toAcceptanceRequestContext(req),
  versionIds: acceptedPolicyVersionIds,
});

export const authController = {
  async register(req: Request, res: Response) {
    const { name, email, phone, password, captchaToken, acceptedPolicyVersionIds } =
      validated.body<RegisterBody>(res);
    const { userId } = await authService.register({
      name,
      email,
      phone,
      password,
      captchaToken,
      remoteIp: req.ip,
      acceptance: toAccountCreationAcceptance(req, acceptedPolicyVersionIds),
    });

    sendSuccess(
      res,
      { userId },
      "Account created. Please check your email to verify your address.",
      HTTP_STATUS.CREATED,
    );
  },

  async verifyEmail(_req: Request, res: Response) {
    const { token } = validated.body<VerifyEmailBody>(res);
    await authService.verifyEmail(token);

    sendSuccess(res, null, "Email verified. You can now sign in.");
  },

  async login(req: Request, res: Response) {
    const { email, password, captchaToken } = validated.body<LoginBody>(res);
    const { accessToken, refreshToken, refreshTokenTtlSeconds, user } = await authService.login(
      email,
      password,
      captchaToken,
      req.ip,
    );

    setRefreshCookie(res, refreshToken, refreshTokenTtlSeconds);
    sendSuccess(res, { accessToken, user }, "Login successful");
  },

  async refresh(req: Request, res: Response) {
    const rawRefreshToken = getRefreshTokenCookie(req);
    const { accessToken, refreshToken, refreshTokenTtlSeconds } = await authService.refresh(
      rawRefreshToken,
      req.ip,
    );

    setRefreshCookie(res, refreshToken, refreshTokenTtlSeconds);
    sendSuccess(res, { accessToken }, "Token refreshed successfully");
  },

  async session(req: Request, res: Response) {
    const { accessToken, user } = await authService.validateSession(getRefreshTokenCookie(req));

    sendSuccess(res, { accessToken, user }, "Session is valid.");
  },

  async logout(req: Request, res: Response) {
    await authService.logout(getRefreshTokenCookie(req), req.ip);

    clearRefreshCookie(res);
    sendSuccess(res, null, "Signed out.");
  },

  async forgotPassword(_req: Request, res: Response) {
    const { email } = validated.body<ForgotPasswordBody>(res);
    await authService.forgotPassword(email);

    sendSuccess(res, null, "If that email is registered, you will receive a reset link shortly.");
  },

  async resetPassword(req: Request, res: Response) {
    const { token, password } = validated.body<ResetPasswordBody>(res);
    await authService.resetPassword(token, password, req.ip);

    clearRefreshCookie(res);
    sendSuccess(res, null, "Password updated. Please sign in with your new password.");
  },

  async completeAccountSetup(req: Request, res: Response) {
    const principal = requireAuthPrincipal(res);
    if (principal.impersonation) throw policyErrors.impersonationForbidden();

    const { name, handle, acceptedPolicyVersionIds } = validated.body<AccountSetupBody>(res);
    const { accessToken, user } = await authService.completeAccountSetup({
      userId: principal.userId,
      name,
      handle,
      acceptedPolicyVersionIds,
      requestContext: toAcceptanceRequestContext(req),
    });

    sendSuccess(res, { accessToken, user }, "Your account is set up.");
  },

  async changePassword(req: Request, res: Response) {
    const principal = requireAuthPrincipal(res);
    if (principal.impersonation) {
      throw new AppError(
        "IMPERSONATION_FORBIDDEN",
        "You can't change the account password while viewing another account.",
        HTTP_STATUS.FORBIDDEN,
      );
    }

    const { currentPassword, newPassword } = validated.body<ChangePasswordBody>(res);
    await authService.changePassword({
      userId: principal.userId,
      currentPassword,
      newPassword,
      currentRefreshToken: getRefreshTokenCookie(req),
      remoteIp: req.ip,
    });

    sendSuccess(res, null, "Password updated. Other devices have been signed out.");
  },

  async registerBrand(req: Request, res: Response) {
    const { inviteToken, name, phone, password, acceptedPolicyVersionIds } =
      validated.body<RegisterBrandBody>(res);
    const { accessToken, refreshToken, refreshTokenTtlSeconds, user } =
      await authService.registerBrand({
        inviteToken,
        name,
        phone,
        password,
        acceptance: toAccountCreationAcceptance(req, acceptedPolicyVersionIds),
      });

    setRefreshCookie(res, refreshToken, refreshTokenTtlSeconds);
    sendSuccess(res, { accessToken, user }, "Brand account created.", HTTP_STATUS.CREATED);
  },

  async getBrandInvite(_req: Request, res: Response) {
    const { token } = validated.query<BrandInviteQuery>(res);
    const invite = await authService.getBrandInvite(token);

    sendSuccess(res, invite, "Invite is valid.");
  },

  async registerAdmin(req: Request, res: Response) {
    const { inviteToken, phone, password, acceptedPolicyVersionIds } =
      validated.body<RegisterAdminBody>(res);
    const { accessToken, refreshToken, refreshTokenTtlSeconds, user } =
      await authService.registerAdmin({
        inviteToken,
        phone,
        password,
        acceptance: toAccountCreationAcceptance(req, acceptedPolicyVersionIds),
      });

    setRefreshCookie(res, refreshToken, refreshTokenTtlSeconds);
    sendSuccess(res, { accessToken, user }, "Admin account created.", HTTP_STATUS.CREATED);
  },

  async getAdminInvite(_req: Request, res: Response) {
    const { token } = validated.query<AdminInviteQuery>(res);
    const invite = await authService.getAdminInvite(token);

    sendSuccess(res, invite, "Invite is valid.");
  },

  async getRiderInvite(_req: Request, res: Response) {
    const { token } = validated.query<RiderInviteQuery>(res);
    const invite = await authService.getRiderInvite(token);

    sendSuccess(res, invite, "Invite is valid.");
  },

  async registerRider(req: Request, res: Response) {
    const { inviteToken, phone, password, acceptedPolicyVersionIds } =
      validated.body<RegisterRiderBody>(res);
    const { accessToken, refreshToken, refreshTokenTtlSeconds, user } =
      await authService.registerRider({
        inviteToken,
        phone,
        password,
        acceptance: toAccountCreationAcceptance(req, acceptedPolicyVersionIds),
      });

    setRefreshCookie(res, refreshToken, refreshTokenTtlSeconds);
    sendSuccess(res, { accessToken, user }, "Rider account created.", HTTP_STATUS.CREATED);
  },

  async getCrmInvite(_req: Request, res: Response) {
    const { token } = validated.query<CrmInviteQuery>(res);
    const invite = await authService.getCrmInvite(token);

    sendSuccess(res, invite, "Invite is valid.");
  },

  async registerFromCrmInvite(req: Request, res: Response) {
    const { inviteToken, name, phone, password, acceptedPolicyVersionIds } =
      validated.body<RegisterCrmInviteBody>(res);
    const { accessToken, refreshToken, refreshTokenTtlSeconds, user, crmMembership } =
      await authService.registerFromCrmInvite({
        inviteToken,
        name,
        phone,
        password,
        acceptance: toAccountCreationAcceptance(req, acceptedPolicyVersionIds),
      });

    setRefreshCookie(res, refreshToken, refreshTokenTtlSeconds);
    await crmAudit.record({
      organizationId: crmMembership.organizationId,
      action: CrmAuditAction.INVITE_ACCEPTED,
      summary: "Accepted a CRM invite",
      actor: {
        actorUserId: user.id,
        actorMembershipId: crmMembership.id,
        ipAddress: req.ip ?? null,
      },
      target: { type: AUDIT_TARGET_TYPE.MEMBERSHIP, id: crmMembership.id },
    });
    sendSuccess(res, { accessToken, user }, "CRM account created.", HTTP_STATUS.CREATED);
  },

  async validateToken(_req: Request, res: Response) {
    const { token, purpose } = validated.query<ValidateTokenQuery>(res);
    await authService.validateToken(token, QUERY_PURPOSE_TO_TOKEN_PURPOSE[purpose]);

    sendSuccess(res, { valid: true }, "Token is valid.");
  },

  async resendVerification(_req: Request, res: Response) {
    const { email } = validated.body<ResendVerificationBody>(res);
    await authService.resendVerification(email);

    sendSuccess(res, null, "If that email is registered, a new verification link is on its way.");
  },

  async me(_req: Request, res: Response) {
    const principal = requireAuthPrincipal(res);

    const user = await authService.getCurrentUser(principal.userId);
    sendSuccess(res, user, "Current user.");
  },
};
