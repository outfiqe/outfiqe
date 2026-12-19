import { MUSE_TERMS_VERSION, normalizeMuseSocialProfile } from "@outfiqe/utils";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { museApplicationReceivedTemplate } from "#email-templates/account.templates.js";
import {
  ImageProcessingStatus,
  MuseApplicationMethod,
  MuseApplicationStatus,
  type MuseSocialPlatform,
} from "#generated/prisma/enums.js";
import { assertCanBeCreator } from "#lib/creator-guard.utils.js";
import { isUniqueConstraintError } from "#lib/prisma.utils.js";
import logger from "#lib/winston.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { imageProcessingService } from "#modules/image-processing/image-processing.service.js";
import { userRepository } from "#modules/users/user.repository.js";
import type { UserRecord } from "#modules/users/user.types.js";

import { emailApplicant, runAfterCommit } from "./muse-application.delivery.js";
import { museApplicationErrors, throwForApplyBlock } from "./muse-application.errors.js";
import { museApplicationRepository } from "./muse-application.repository.js";
import type {
  CreateMuseApplicationBody,
  UpdateMuseApplicationBody,
} from "./muse-application.schemas.js";
import type {
  MuseApplicationAnswers,
  MuseApplicationPhotoInput,
  MuseApplicationSocialProfileInput,
  MyMuseApplicationState,
  PublicMuseApplication,
} from "./muse-application.types.js";
import {
  emptyToNull,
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

const resolveSocialProfile = async (
  platform: MuseSocialPlatform,
  socialProfileInput: string,
  ownApplicationId: string | null,
): Promise<MuseApplicationSocialProfileInput> => {
  const normalizedProfile = normalizeMuseSocialProfile(platform, socialProfileInput);
  if (!normalizedProfile) throw museApplicationErrors.invalidSocialProfile();

  const socialProfile: MuseApplicationSocialProfileInput = {
    socialPlatform: platform,
    socialHandle: normalizedProfile.handle,
    socialProfileUrl: normalizedProfile.profileUrl,
  };
  if (
    await museApplicationRepository.isSocialProfileClaimedByAnother(socialProfile, ownApplicationId)
  ) {
    throw museApplicationErrors.socialProfileAlreadySubmitted();
  }
  return socialProfile;
};

const resolveSubmissionSocialProfile = async (
  body: CreateMuseApplicationBody,
): Promise<MuseApplicationSocialProfileInput | null> => {
  switch (body.method) {
    case MuseApplicationMethod.SOCIAL_PROFILE:
      return resolveSocialProfile(body.socialPlatform, body.socialProfile, null);
    case MuseApplicationMethod.ON_PLATFORM:
      return body.socialPlatform && body.socialProfile
        ? resolveSocialProfile(body.socialPlatform, body.socialProfile, null)
        : null;
    case MuseApplicationMethod.OUTFIT_PHOTOS:
      return null;
    default: {
      const unhandledMethod: never = body;
      throw new Error(`Unhandled muse application method: ${JSON.stringify(unhandledMethod)}`);
    }
  }
};

const resolvePhotos = async (
  userId: string,
  imageAssetIds: string[],
): Promise<MuseApplicationPhotoInput[]> => {
  const photoSources = await imageProcessingService.findOwnedPhotoSources(imageAssetIds, userId);
  const sourcesByAssetId = new Map(
    photoSources.map((photoSource) => [photoSource.id, photoSource]),
  );

  const checksums = new Set<string>();
  return imageAssetIds.map((imageAssetId) => {
    const photoSource = sourcesByAssetId.get(imageAssetId);
    if (
      !photoSource ||
      photoSource.status === ImageProcessingStatus.FAILED ||
      photoSource.sourceUrl === null
    ) {
      throw museApplicationErrors.photoUnusable();
    }
    if (checksums.has(photoSource.checksum)) throw museApplicationErrors.duplicatePhoto();
    checksums.add(photoSource.checksum);
    return {
      imageAssetId,
      url: photoSource.sourceUrl,
      checksum: photoSource.checksum,
    };
  });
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
  throw museApplicationErrors.socialProfileAlreadySubmitted();
};

const pickAnswerChanges = (body: UpdateMuseApplicationBody): Partial<MuseApplicationAnswers> => {
  const { introduction, whyMuse, styleInterests, contentExperience, preferredChannel } = body;
  return {
    ...(introduction !== undefined ? { introduction } : {}),
    ...(whyMuse !== undefined ? { whyMuse } : {}),
    ...(styleInterests !== undefined ? { styleInterests } : {}),
    ...(contentExperience !== undefined
      ? { contentExperience: emptyToNull(contentExperience) }
      : {}),
    ...(preferredChannel !== undefined ? { preferredChannel: emptyToNull(preferredChannel) } : {}),
  };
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
    const isOnPlatformWithoutEligibility =
      body.method === MuseApplicationMethod.ON_PLATFORM && !isEligible;
    if ((!isEligible && !isInvited) || isOnPlatformWithoutEligibility) {
      throw museApplicationErrors.notEligible();
    }
    const eligibilitySnapshot = await museEligibilityService.captureSnapshot(
      user,
      eligibilityAssessment,
    );

    const socialProfile = await resolveSubmissionSocialProfile(body);
    const photos =
      body.method === MuseApplicationMethod.OUTFIT_PHOTOS
        ? await resolvePhotos(userId, body.imageAssetIds)
        : [];

    try {
      const application = await museApplicationRepository.createSubmission({
        userId,
        method: body.method,
        answers: {
          introduction: body.introduction,
          whyMuse: body.whyMuse,
          styleInterests: body.styleInterests,
          contentExperience: emptyToNull(body.contentExperience),
          preferredChannel: emptyToNull(body.preferredChannel),
        },
        socialProfile,
        photos,
        termsVersion: body.termsVersion,
        marketingOptIn: body.marketingOptIn ?? false,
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

    const canChangeSocialProfile = latestApplication.method !== MuseApplicationMethod.OUTFIT_PHOTOS;
    const canChangePhotos = latestApplication.method === MuseApplicationMethod.OUTFIT_PHOTOS;
    const isChangingSocialProfile = body.socialPlatform !== undefined;
    const isChangingPhotos = body.imageAssetIds !== undefined;
    if (
      (isChangingSocialProfile && !canChangeSocialProfile) ||
      (isChangingPhotos && !canChangePhotos)
    ) {
      throw museApplicationErrors.fieldNotApplicable();
    }

    const socialProfile =
      body.socialPlatform !== undefined && body.socialProfile !== undefined
        ? await resolveSocialProfile(body.socialPlatform, body.socialProfile, latestApplication.id)
        : null;
    const photos = body.imageAssetIds ? await resolvePhotos(userId, body.imageAssetIds) : null;

    try {
      const application = await museApplicationRepository.resubmitAfterMoreInfo({
        applicationId: latestApplication.id,
        userId,
        answerChanges: pickAnswerChanges(body),
        socialProfile,
        photos,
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
