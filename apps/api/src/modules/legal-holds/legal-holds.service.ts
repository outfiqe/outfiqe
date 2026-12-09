import { prisma } from "#db/prisma.js";
import type { LegalHold } from "#generated/prisma/client.js";
import { buildCursorPage, NEXT_PAGE_PROBE_ROWS } from "#lib/pagination.utils.js";
import { isUniqueConstraintError } from "#lib/prisma.utils.js";

import { legalHoldErrors } from "./legal-holds.errors.js";
import { lockHoldableRows } from "./legal-holds.locks.js";
import { legalHoldRepository } from "./legal-holds.repository.js";
import type {
  CreateLegalHoldBody,
  ExtendLegalHoldReviewBody,
  ListLegalHoldsQuery,
  ReleaseLegalHoldBody,
} from "./legal-holds.schemas.js";

const assertReviewDateInFuture = (reviewDueAt: Date): void => {
  if (reviewDueAt.getTime() <= Date.now()) throw legalHoldErrors.reviewDateInPast();
};

export const legalHoldService = {
  async open(input: CreateLegalHoldBody, actorUserId: string): Promise<LegalHold> {
    assertReviewDateInFuture(input.reviewDueAt);
    try {
      return await prisma.$transaction(async (tx) => {
        await lockHoldableRows(tx, input.targetType, [input.targetId]);
        const isHoldable = await legalHoldRepository.isTargetStillHoldable(
          tx,
          input.targetType,
          input.targetId,
        );
        if (!isHoldable) throw legalHoldErrors.targetNotFound();
        return legalHoldRepository.insert(tx, { ...input, createdById: actorUserId });
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) throw legalHoldErrors.alreadyHeld();
      throw error;
    }
  },

  async list({ status, cursor, limit }: ListLegalHoldsQuery) {
    const rows = await legalHoldRepository.list({
      status,
      cursor,
      take: limit + NEXT_PAGE_PROBE_ROWS,
    });
    return buildCursorPage(rows, limit, ({ id }) => id);
  },

  async get(holdId: string): Promise<LegalHold> {
    const hold = await legalHoldRepository.findById(holdId);
    if (!hold) throw legalHoldErrors.notFound();
    return hold;
  },

  async extendReview(holdId: string, input: ExtendLegalHoldReviewBody): Promise<LegalHold> {
    assertReviewDateInFuture(input.reviewDueAt);
    const isExtended = await legalHoldRepository.extendReviewDate(
      holdId,
      input.reviewDueAt,
      prisma,
    );
    if (!isExtended) {
      await this.get(holdId);
      throw legalHoldErrors.alreadyReleased();
    }
    return this.get(holdId);
  },

  async release(
    holdId: string,
    { note }: ReleaseLegalHoldBody,
    actorUserId: string,
  ): Promise<LegalHold> {
    const hold = await this.get(holdId);
    await prisma.$transaction(async (tx) => {
      const isReleased = await legalHoldRepository.release(
        holdId,
        { releasedById: actorUserId, releaseNote: note, releasedAt: new Date() },
        tx,
      );
      if (!isReleased) throw legalHoldErrors.alreadyReleased();
      await legalHoldRepository.resumeDeferredErasures(tx, hold.targetType, hold.targetId);
    });
    return this.get(holdId);
  },
};
