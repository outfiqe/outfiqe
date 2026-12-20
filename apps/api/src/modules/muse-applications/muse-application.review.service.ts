import { MUSE_REAPPLY_COOLDOWN_DAYS, MUSE_REOPEN_WINDOW_DAYS } from "@outfiqe/utils";
import { addDays, subDays } from "date-fns";

import { env } from "#config/env.config.js";
import {
  creatorApprovedTemplate,
  museApplicationMoreInfoTemplate,
  museApplicationRejectedTemplate,
} from "#email-templates/account.templates.js";
import { DomainEvents, eventBus } from "#events/event-bus.js";
import { buildCursorPage } from "#lib/pagination.utils.js";
import { isForeignKeyConstraintError, isUniqueConstraintError } from "#lib/prisma.utils.js";
import logger from "#lib/winston.utils.js";
import { productService } from "#modules/products/product.service.js";

import { MUSE_APPLICATION_WEB_PATH } from "./muse-application.constants.js";
import { emailApplicant, runAfterCommit } from "./muse-application.delivery.js";
import { museApplicationErrors } from "./muse-application.errors.js";
import { museApplicationReviewRepository } from "./muse-application.review.repository.js";
import type {
  ListMuseApplicationsQuery,
  RejectMuseApplicationBody,
  RequestMuseApplicationInfoBody,
} from "./muse-application.schemas.js";
import type {
  MuseApplicationReviewDetail,
  MuseApplicationReviewNote,
  MuseApplicationReviewPage,
} from "./muse-application.types.js";
import { formatReapplyDateLabel } from "./muse-application.utils.js";

const requireReviewDetail = async (applicationId: string): Promise<MuseApplicationReviewDetail> => {
  const detail = await museApplicationReviewRepository.findDetail(applicationId);
  if (!detail) throw museApplicationErrors.reviewApplicationNotFound();
  return detail;
};

const translateReopenConflict = (error: unknown): never => {
  if (isUniqueConstraintError(error)) throw museApplicationErrors.reopenBlocked();
  throw error;
};

export const museApplicationReviewService = {
  async list(query: ListMuseApplicationsQuery): Promise<MuseApplicationReviewPage> {
    const rows = await museApplicationReviewRepository.list(query);
    const { items: applications, nextCursor } = buildCursorPage(rows, query.limit, (row) => row.id);
    return { applications, nextCursor };
  },

  async getDetail(applicationId: string): Promise<MuseApplicationReviewDetail> {
    return requireReviewDetail(applicationId);
  },

  async startReview(applicationId: string, staffId: string): Promise<MuseApplicationReviewDetail> {
    await museApplicationReviewRepository.startReview(applicationId, staffId);
    logger.info(`Muse application review started: ${applicationId} by staff ${staffId}`);
    return requireReviewDetail(applicationId);
  },

  async approve(applicationId: string, staffId: string): Promise<MuseApplicationReviewDetail> {
    await museApplicationReviewRepository.approve(applicationId, staffId, new Date());
    logger.info(`Muse application approved: ${applicationId} by staff ${staffId}`);

    const detail = await requireReviewDetail(applicationId);
    const { id: applicantId, email } = detail.applicant;
    await runAfterCommit("approval recount", () =>
      productService.recountWornByForCreator(applicantId),
    );
    await runAfterCommit("approval event", () =>
      eventBus.publish(DomainEvents.CREATOR_APPROVED, { userId: applicantId }),
    );
    const { subject, html } = creatorApprovedTemplate();
    await runAfterCommit("approval email", () =>
      emailApplicant(applicationId, {
        to: email,
        subject,
        body: "Your Outfiqe muse account is approved.",
        html,
      }),
    );
    return detail;
  },

  async reject(
    applicationId: string,
    staffId: string,
    { reason }: RejectMuseApplicationBody,
  ): Promise<MuseApplicationReviewDetail> {
    const decidedAt = new Date();
    const reapplyAllowedAt = addDays(decidedAt, MUSE_REAPPLY_COOLDOWN_DAYS);
    await museApplicationReviewRepository.reject({
      applicationId,
      actorId: staffId,
      reason,
      decidedAt,
      reapplyAllowedAt,
    });
    logger.info(`Muse application rejected: ${applicationId} by staff ${staffId}`);

    const detail = await requireReviewDetail(applicationId);
    const { subject, html } = museApplicationRejectedTemplate({
      reason,
      reapplyDateLabel: formatReapplyDateLabel(reapplyAllowedAt),
    });
    await runAfterCommit("rejection email", () =>
      emailApplicant(applicationId, {
        to: detail.applicant.email,
        subject,
        body: `An update on your Outfiqe muse application. ${reason}`,
        html,
      }),
    );
    return detail;
  },

  async requestInfo(
    applicationId: string,
    staffId: string,
    { message }: RequestMuseApplicationInfoBody,
  ): Promise<MuseApplicationReviewDetail> {
    await museApplicationReviewRepository.requestInfo(applicationId, staffId, message);
    logger.info(`Muse application info requested: ${applicationId} by staff ${staffId}`);

    const detail = await requireReviewDetail(applicationId);
    await runAfterCommit("more-info event", () =>
      eventBus.publish(DomainEvents.MUSE_APPLICATION_MORE_INFO_REQUESTED, {
        userId: detail.applicant.id,
        applicationId,
      }),
    );
    const applicationUrl = `${env.FRONTEND_URL}${MUSE_APPLICATION_WEB_PATH}`;
    const { subject, html } = museApplicationMoreInfoTemplate({ message, applicationUrl });
    await runAfterCommit("more-info email", () =>
      emailApplicant(applicationId, {
        to: detail.applicant.email,
        subject,
        body: `${message}\n\nUpdate your application: ${applicationUrl}`,
        html,
      }),
    );
    return detail;
  },

  async reopen(applicationId: string, staffId: string): Promise<MuseApplicationReviewDetail> {
    const rejectedAfter = subDays(new Date(), MUSE_REOPEN_WINDOW_DAYS);
    try {
      await museApplicationReviewRepository.reopen(applicationId, staffId, rejectedAfter);
    } catch (error) {
      translateReopenConflict(error);
    }
    logger.info(`Muse application reopened: ${applicationId} by staff ${staffId}`);
    return requireReviewDetail(applicationId);
  },

  async addNote(
    applicationId: string,
    staffId: string,
    body: string,
  ): Promise<MuseApplicationReviewNote> {
    try {
      return await museApplicationReviewRepository.addNote(applicationId, staffId, body);
    } catch (error) {
      if (isForeignKeyConstraintError(error))
        throw museApplicationErrors.reviewApplicationNotFound();
      throw error;
    }
  },
};
