import { MUSE_TERMS_VERSION } from "@outfiqe/utils";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { museApplicationReceivedTemplate } from "#email-templates/account.templates.js";
import { MuseApplicationStatus } from "#generated/prisma/enums.js";
import { assertCanBeCreator } from "#lib/creator-guard.utils.js";
import { isUniqueConstraintError } from "#lib/prisma.utils.js";
import logger from "#lib/winston.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { userRepository } from "#modules/users/user.repository.js";
import type { UserRecord } from "#modules/users/user.types.js";

import { emailApplicant, runAfterCommit } from "./muse-application.delivery.js";
import { museApplicationErrors, throwForApplyBlock } from "./muse-application.errors.js";
import { museApplicationRepository } from "./muse-application.repository.js";
import type {
  CreateMuseApplicationBody,
  UpdateMuseApplicationBody,
} from "./muse-application.schemas.js";
import type { MyMuseApplicationState, PublicMuseApplication } from "./muse-application.types.js";
import {
  isActiveMuseApplicationStatus,
  resolveApplyBlock,
  toPublicMuseApplication,
} from "./muse-application.utils.js";
import { museEligibilityService } from "./muse-eligibility.service.js";

const requireUser = async (userId: string): Promise<UserRecord> => {
  const user = await userRepository.findById(userId);
  if (!user) throw new AppError("USER_NOT_FOUND", "User not found.", HTTP_STATUS.NOT_FOUND);
  return user;
};

const notifyApplicationReceived = async (
  applicationId: string,
  applicantEmail: string,
): Promise<void> => {
  const { subject, html } = museApplicationReceivedTemplate();
  await runAfterCommit("received email", () =>
    emailApplicant(applicationId, {
      to: applicantEmail,
      subject,
      body: "We received your Outfiqe muse application and will review it soon.",
      html,
    }),
  );
};

const translateUniqueViolation = async (userId: string, error: unknown): Promise<never> => {
  if (!isUniqueConstraintError(error)) throw error;
  if (await museApplicationRepository.hasActiveApplication(userId)) {
    throw museApplicationErrors.activeApplicationExists();
  }
  throw error;
};

export const museApplicationService = {
  async submit(userId: string, body: CreateMuseApplicationBody): Promise<PublicMuseApplication> {
    const user = await requireUser(userId);
    assertCanBeCreator(user);
    if (body.termsVersion !== MUSE_TERMS_VERSION) throw museApplicationErrors.termsOutdated();

    const latestApplication = await museApplicationRepository.findLatestForUser(userId);
    const submittedAt = new Date();
    const blockReason = resolveApplyBlock(user, latestApplication, submittedAt);
    if (blockReason) throwForApplyBlock(blockReason, latestApplication?.reapplyAllowedAt ?? null);

    const eligibilityAssessment = await museEligibilityService.assessForSubmission(user);
    const { isEligible, isInvited } = eligibilityAssessment.eligibility;
    if (!isEligible && !isInvited) throw museApplicationErrors.notEligible();
    const eligibilitySnapshot = await museEligibilityService.captureSnapshot(
      user,
      eligibilityAssessment,
    );

    try {
      const application = await museApplicationRepository.createSubmission({
        userId,
        introduction: body.introduction ?? "",
        termsVersion: body.termsVersion,
        marketingOptIn: body.marketingOptIn,
        submittedAt,
        eligibilitySnapshot,
        requiresInvite: !isEligible,
      });
      logger.info(`Muse application submitted: ${application.id} by ${userId}`);
      await notifyApplicationReceived(application.id, user.email);
      return toPublicMuseApplication(application);
    } catch (error) {
      return translateUniqueViolation(userId, error);
    }
  },

  async getMine(userId: string): Promise<MyMuseApplicationState> {
    const user = await requireUser(userId);
    const latestApplication = await museApplicationRepository.findLatestForUser(userId);
    const blockReason = resolveApplyBlock(user, latestApplication, new Date());

    return {
      application: latestApplication ? toPublicMuseApplication(latestApplication) : null,
      canApply: blockReason === null,
      cannotApplyReason: blockReason,
    };
  },

  async updateMine(
    userId: string,
    body: UpdateMuseApplicationBody,
  ): Promise<PublicMuseApplication> {
    const latestApplication = await museApplicationRepository.findLatestForUser(userId);
    if (!latestApplication) throw museApplicationErrors.applicationNotFound();
    if (latestApplication.status !== MuseApplicationStatus.MORE_INFO_REQUIRED) {
      throw museApplicationErrors.applicationNotEditable();
    }

    try {
      const application = await museApplicationRepository.resubmitAfterMoreInfo({
        applicationId: latestApplication.id,
        userId,
        introduction: body.introduction,
      });
      logger.info(`Muse application resubmitted: ${application.id} by ${userId}`);
      return toPublicMuseApplication(application);
    } catch (error) {
      return translateUniqueViolation(userId, error);
    }
  },

  async withdrawMine(userId: string): Promise<PublicMuseApplication> {
    const latestApplication = await museApplicationRepository.findLatestForUser(userId);
    if (!latestApplication) throw museApplicationErrors.applicationNotFound();
    if (!isActiveMuseApplicationStatus(latestApplication.status)) {
      throw museApplicationErrors.applicationNotWithdrawable();
    }

    const withdrawnApplication = await museApplicationRepository.withdraw(
      latestApplication.id,
      userId,
    );
    logger.info(`Muse application withdrawn: ${withdrawnApplication.id} by ${userId}`);
    return toPublicMuseApplication(withdrawnApplication);
  },
};
