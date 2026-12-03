import { prisma } from "#db/prisma.js";
import { Prisma } from "#generated/prisma/client.js";
import { CreatorStatus, type MuseApplicationStatus } from "#generated/prisma/enums.js";
import { assertCanBeCreator } from "#lib/creator-guard.utils.js";

import {
  ACTIVE_MUSE_APPLICATION_STATUSES,
  MUSE_REVIEW_TRANSITION,
  REVIEW_DETAIL_INCLUDE,
  REVIEW_NOTE_SELECT,
  REVIEW_ROW_SELECT,
} from "./muse-application.constants.js";
import { museApplicationErrors } from "./muse-application.errors.js";
import type { ListMuseApplicationsQuery } from "./muse-application.schemas.js";
import type {
  MuseApplicationReviewDetail,
  MuseApplicationReviewNote,
  MuseApplicationReviewRow,
  RejectMuseApplicationInput,
  ReusedPhotoMatch,
  ReusedPhotoRow,
  ReviewTransitionInput,
} from "./muse-application.types.js";
import {
  groupReusedPhotoMatches,
  isActiveMuseApplicationStatus,
  isTerminalMuseApplicationStatus,
  toReviewDetail,
  toReviewRow,
} from "./muse-application.utils.js";

const buildListWhere = ({
  status,
  q,
}: Pick<ListMuseApplicationsQuery, "status" | "q">): Prisma.MuseApplicationWhereInput => ({
  status: status ?? { in: [...ACTIVE_MUSE_APPLICATION_STATUSES] },
  ...(q
    ? {
        user: {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { handle: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
          ],
        },
      }
    : {}),
});

const buildListOrderBy = (
  status: MuseApplicationStatus | undefined,
): Prisma.MuseApplicationOrderByWithRelationInput[] =>
  status === undefined || isActiveMuseApplicationStatus(status)
    ? [{ submittedAt: "asc" }, { id: "asc" }]
    : [{ decidedAt: { sort: "desc", nulls: "last" } }, { updatedAt: "desc" }, { id: "desc" }];

const findApplicationIdsSharingPhotosWithOtherApplicants = async (
  applicationIds: string[],
): Promise<Set<string>> => {
  if (applicationIds.length === 0) return new Set();
  const rows = await prisma.$queryRaw<{ application_id: string }[]>(Prisma.sql`
    SELECT DISTINCT image.application_id
    FROM muse_application_images image
    JOIN muse_applications application ON application.id = image.application_id
    JOIN muse_application_images other_image ON other_image.checksum = image.checksum
    JOIN muse_applications other_application ON other_application.id = other_image.application_id
    WHERE image.application_id = ANY(${applicationIds}::uuid[])
      AND other_application.user_id <> application.user_id
  `);
  return new Set(rows.map((row) => row.application_id));
};

const findReusedPhotoMatches = async (applicationId: string): Promise<ReusedPhotoMatch[]> => {
  const rows = await prisma.$queryRaw<ReusedPhotoRow[]>(Prisma.sql`
    SELECT
      image.id AS image_id,
      other_application.id AS other_application_id,
      other_user.name AS other_applicant_name,
      other_application.status::text AS other_status
    FROM muse_application_images image
    JOIN muse_applications application ON application.id = image.application_id
    JOIN muse_application_images other_image ON other_image.checksum = image.checksum
    JOIN muse_applications other_application ON other_application.id = other_image.application_id
    JOIN users other_user ON other_user.id = other_application.user_id
    WHERE image.application_id = ${applicationId}::uuid
      AND other_application.user_id <> application.user_id
    ORDER BY other_application.submitted_at DESC
  `);
  return groupReusedPhotoMatches(rows);
};

const isStillInStatus = async (
  tx: Prisma.TransactionClient,
  applicationId: string,
  expectedStatus: MuseApplicationStatus,
): Promise<boolean> => {
  const latest = await tx.museApplication.findUnique({
    where: { id: applicationId },
    select: { status: true },
  });
  return latest?.status === expectedStatus;
};

const runTransition = async (input: ReviewTransitionInput): Promise<void> => {
  const { applicationId, actorId, rule, applicationChanges, guard, eventNote, applyUserChanges } =
    input;

  await prisma.$transaction(async (tx) => {
    const current = await tx.museApplication.findUnique({
      where: { id: applicationId },
      select: { status: true, userId: true },
    });
    if (!current) throw museApplicationErrors.reviewApplicationNotFound();
    if (!rule.allowedFrom.includes(current.status)) {
      throw isTerminalMuseApplicationStatus(current.status)
        ? museApplicationErrors.applicationAlreadyDecided()
        : museApplicationErrors.invalidStatusTransition();
    }

    const claim = await tx.museApplication.updateMany({
      where: { id: applicationId, status: current.status, ...guard?.where },
      data: { ...applicationChanges, status: rule.toStatus },
    });
    if (claim.count === 0) {
      throw guard && (await isStillInStatus(tx, applicationId, current.status))
        ? guard.failure()
        : museApplicationErrors.applicationAlreadyDecided();
    }

    await tx.museApplicationEvent.create({
      data: {
        applicationId,
        actorId,
        fromStatus: current.status,
        toStatus: rule.toStatus,
        note: eventNote ?? null,
      },
    });

    if (applyUserChanges) {
      const applicant = await tx.user.findUniqueOrThrow({
        where: { id: current.userId },
        select: { id: true, role: true, isCreator: true, creatorStatus: true },
      });
      await applyUserChanges(tx, applicant);
    }
  });
};

export const museApplicationReviewRepository = {
  async list(query: ListMuseApplicationsQuery): Promise<MuseApplicationReviewRow[]> {
    const { status, q, cursor, limit } = query;
    const applications = await prisma.museApplication.findMany({
      where: buildListWhere({ status, q }),
      orderBy: buildListOrderBy(status),
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: REVIEW_ROW_SELECT,
    });

    const reusedApplicationIds = await findApplicationIdsSharingPhotosWithOtherApplicants(
      applications.map(({ id }) => id),
    );
    return applications.map((application) =>
      toReviewRow(application, reusedApplicationIds.has(application.id)),
    );
  },

  async findDetail(applicationId: string): Promise<MuseApplicationReviewDetail | null> {
    const application = await prisma.museApplication.findUnique({
      where: { id: applicationId },
      include: REVIEW_DETAIL_INCLUDE,
    });
    if (!application) return null;

    const [previousApplications, reusedPhotos] = await Promise.all([
      prisma.museApplication.findMany({
        where: { userId: application.userId, id: { not: applicationId } },
        orderBy: { submittedAt: "desc" },
        select: { id: true, status: true, submittedAt: true, decidedAt: true },
      }),
      findReusedPhotoMatches(applicationId),
    ]);

    return toReviewDetail(application, previousApplications, reusedPhotos);
  },

  async startReview(applicationId: string, actorId: string): Promise<void> {
    await runTransition({ applicationId, actorId, rule: MUSE_REVIEW_TRANSITION.START_REVIEW });
  },

  async approve(applicationId: string, actorId: string, decidedAt: Date): Promise<void> {
    await runTransition({
      applicationId,
      actorId,
      rule: MUSE_REVIEW_TRANSITION.APPROVE,
      applicationChanges: { decidedAt, decidedById: actorId },
      applyUserChanges: async (tx, applicant) => {
        assertCanBeCreator(applicant);
        await tx.user.update({
          where: { id: applicant.id },
          data: {
            isCreator: true,
            creatorStatus: CreatorStatus.APPROVED,
            creatorApprovedAt: decidedAt,
          },
        });
      },
    });
  },

  async reject(input: RejectMuseApplicationInput): Promise<void> {
    const { applicationId, actorId, reason, decidedAt, reapplyAllowedAt } = input;
    await runTransition({
      applicationId,
      actorId,
      rule: MUSE_REVIEW_TRANSITION.REJECT,
      applicationChanges: {
        decidedAt,
        decidedById: actorId,
        decisionReason: reason,
        reapplyAllowedAt,
      },
      eventNote: reason,
      applyUserChanges: async (tx, applicant) => {
        await tx.user.updateMany({
          where: { id: applicant.id, isCreator: false },
          data: { creatorStatus: CreatorStatus.REJECTED },
        });
      },
    });
  },

  async requestInfo(applicationId: string, actorId: string, message: string): Promise<void> {
    await runTransition({
      applicationId,
      actorId,
      rule: MUSE_REVIEW_TRANSITION.REQUEST_INFO,
      applicationChanges: { moreInfoRequest: message },
      eventNote: message,
    });
  },

  async reopen(applicationId: string, actorId: string, rejectedAfter: Date): Promise<void> {
    await runTransition({
      applicationId,
      actorId,
      rule: MUSE_REVIEW_TRANSITION.REOPEN,
      applicationChanges: {
        decidedAt: null,
        decidedById: null,
        decisionReason: null,
        reapplyAllowedAt: null,
      },
      guard: {
        where: { decidedAt: { gte: rejectedAfter } },
        failure: museApplicationErrors.reopenWindowClosed,
      },
      applyUserChanges: async (tx, applicant) => {
        if (applicant.isCreator || applicant.creatorStatus === CreatorStatus.APPROVED) {
          throw museApplicationErrors.alreadyAMuse();
        }
        await tx.user.updateMany({
          where: { id: applicant.id, creatorStatus: CreatorStatus.REJECTED },
          data: { creatorStatus: CreatorStatus.PENDING },
        });
      },
    });
  },

  async addNote(
    applicationId: string,
    authorId: string,
    body: string,
  ): Promise<MuseApplicationReviewNote> {
    return prisma.museApplicationNote.create({
      data: { applicationId, authorId, body },
      select: REVIEW_NOTE_SELECT,
    });
  },
};
