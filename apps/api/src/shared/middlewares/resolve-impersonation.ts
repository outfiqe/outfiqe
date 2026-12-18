import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import type { ImpersonationActor, ImpersonationContext } from "#types/token.types.js";

import { AppError } from "./error-handler.js";

export const resolveImpersonation = async (
  actor: ImpersonationActor,
  tokenSubject: string,
): Promise<ImpersonationContext> => {
  const session = await prisma.impersonationSession.findUnique({
    where: { id: actor.sid },
    select: { revokedAt: true, expiresAt: true, organizationId: true, targetUserId: true },
  });

  if (
    !session ||
    session.revokedAt !== null ||
    session.expiresAt <= new Date() ||
    session.targetUserId !== tokenSubject
  ) {
    throw new AppError(
      "IMPERSONATION_ENDED",
      "This impersonation session is no longer valid.",
      HTTP_STATUS.UNAUTHORIZED,
    );
  }

  return {
    sessionId: actor.sid,
    byUserId: actor.sub,
    organizationId: session.organizationId,
    scope: actor.scope,
  };
};
