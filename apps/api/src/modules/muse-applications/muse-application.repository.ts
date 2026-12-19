import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import {
  CreatorStatus,
  MuseApplicationMethod,
  MuseApplicationStatus,
} from "#generated/prisma/enums.js";

import {
  ACTIVE_MUSE_APPLICATION_STATUSES,
  ON_PLATFORM_BLANK_ANSWERS,
} from "./muse-application.constants.js";
import { museApplicationErrors } from "./muse-application.errors.js";
import type {
  CreateMuseApplicationInput,
  MuseApplicationWithImages,
  ResubmitMuseApplicationInput,
} from "./muse-application.types.js";
import { museInviteRepository } from "./muse-invite.repository.js";

const IMAGES_IN_DISPLAY_ORDER = { orderBy: { sortOrder: "asc" } } as const;

const buildExpiredPhotoApplicationWhere = (cutoff: Date): Prisma.MuseApplicationWhereInput => ({
  OR: [
    { status: MuseApplicationStatus.REJECTED, decidedAt: { lt: cutoff } },
    { status: MuseApplicationStatus.WITHDRAWN, updatedAt: { lt: cutoff } },
  ],
});

export const museApplicationRepository = {
  async findExpiredPhotos(
    cutoff: Date,
    batchSize: number,
  ): Promise<{ id: string; imageAssetId: string | null }[]> {
    return prisma.museApplicationImage.findMany({
      where: { application: buildExpiredPhotoApplicationWhere(cutoff) },
      select: { id: true, imageAssetId: true },
      take: batchSize,
    });
  },

  async deleteExpiredPhotos(photoIds: string[], cutoff: Date): Promise<number> {
    const { count } = await prisma.museApplicationImage.deleteMany({
      where: { id: { in: photoIds }, application: buildExpiredPhotoApplicationWhere(cutoff) },
    });
    return count;
  },

  async findLatestForUser(userId: string): Promise<MuseApplicationWithImages | null> {
    return prisma.museApplication.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: { images: IMAGES_IN_DISPLAY_ORDER },
    });
  },

  async hasActiveApplication(userId: string): Promise<boolean> {
    const activeApplication = await prisma.museApplication.findFirst({
      where: { userId, status: { in: [...ACTIVE_MUSE_APPLICATION_STATUSES] } },
      select: { id: true },
    });
    return activeApplication !== null;
  },

  async createSubmission(input: CreateMuseApplicationInput): Promise<MuseApplicationWithImages> {
    const { userId, introduction, termsVersion, marketingOptIn } = input;
    const { submittedAt, eligibilitySnapshot, requiresInvite } = input;

    return prisma.$transaction(async (tx) => {
      const application = await tx.museApplication.create({
        data: {
          userId,
          method: MuseApplicationMethod.ON_PLATFORM,
          introduction,
          ...ON_PLATFORM_BLANK_ANSWERS,
          termsVersion,
          termsAcceptedAt: submittedAt,
          marketingOptIn,
          marketingOptInAt: marketingOptIn ? submittedAt : null,
          consentAccuracyAt: submittedAt,
          consentContentRightsAt: submittedAt,
          consentReviewProcessingAt: submittedAt,
          submittedAt,
          eligibilitySnapshot,
          events: {
            create: {
              actorId: userId,
              fromStatus: null,
              toStatus: MuseApplicationStatus.PENDING_REVIEW,
            },
          },
        },
        include: { images: IMAGES_IN_DISPLAY_ORDER },
      });

      await tx.user.update({
        where: { id: userId },
        data: { creatorStatus: CreatorStatus.PENDING },
      });

      const isInviteConsumed = await museInviteRepository.consumeActiveInvite(
        tx,
        userId,
        submittedAt,
      );
      if (requiresInvite && !isInviteConsumed) throw museApplicationErrors.notEligible();

      return application;
    });
  },

  async resubmitAfterMoreInfo(
    input: ResubmitMuseApplicationInput,
  ): Promise<MuseApplicationWithImages> {
    const { applicationId, userId, introduction } = input;

    return prisma.$transaction(async (tx) => {
      const claim = await tx.museApplication.updateMany({
        where: { id: applicationId, userId, status: MuseApplicationStatus.MORE_INFO_REQUIRED },
        data: {
          introduction,
          status: MuseApplicationStatus.PENDING_REVIEW,
          submittedAt: new Date(),
        },
      });
      if (claim.count === 0) throw museApplicationErrors.applicationNotEditable();

      await tx.museApplicationEvent.create({
        data: {
          applicationId,
          actorId: userId,
          fromStatus: MuseApplicationStatus.MORE_INFO_REQUIRED,
          toStatus: MuseApplicationStatus.PENDING_REVIEW,
        },
      });

      return tx.museApplication.findUniqueOrThrow({
        where: { id: applicationId },
        include: { images: IMAGES_IN_DISPLAY_ORDER },
      });
    });
  },

  async withdraw(applicationId: string, userId: string): Promise<MuseApplicationWithImages> {
    return prisma.$transaction(async (tx) => {
      const current = await tx.museApplication.findFirst({
        where: { id: applicationId, userId },
        select: { status: true },
      });
      if (!current || !ACTIVE_MUSE_APPLICATION_STATUSES.includes(current.status)) {
        throw museApplicationErrors.applicationNotWithdrawable();
      }

      const claim = await tx.museApplication.updateMany({
        where: { id: applicationId, userId, status: current.status },
        data: { status: MuseApplicationStatus.WITHDRAWN },
      });
      if (claim.count === 0) throw museApplicationErrors.applicationNotWithdrawable();

      await tx.museApplicationEvent.create({
        data: {
          applicationId,
          actorId: userId,
          fromStatus: current.status,
          toStatus: MuseApplicationStatus.WITHDRAWN,
        },
      });
      await tx.user.updateMany({
        where: { id: userId, creatorStatus: CreatorStatus.PENDING },
        data: { creatorStatus: CreatorStatus.NONE },
      });

      return tx.museApplication.findUniqueOrThrow({
        where: { id: applicationId },
        include: { images: IMAGES_IN_DISPLAY_ORDER },
      });
    });
  },
};
