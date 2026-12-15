import { env } from "#config/env.config.js";
import { prisma } from "#db/prisma.js";
import { ExternalDeletionService, ExternalDeletionStatus } from "#generated/prisma/enums.js";
import logger from "#lib/winston.utils.js";

import { isErasureHeld } from "./account-erasure.holds.js";
import {
  ERASURE_ERROR_MAX_LENGTH,
  ERASURE_STEP_RESULT,
  type ErasureStepResult,
  POSTHOG_PERSON_DELETE_TIMEOUT_MS,
} from "./account-privacy.constants.js";

const NO_FAILURES = 0;

type SettledDeletionStatus =
  typeof ExternalDeletionStatus.DONE | typeof ExternalDeletionStatus.NOT_APPLICABLE;

const deletePosthogPerson = async (userId: string): Promise<SettledDeletionStatus> => {
  if (!env.POSTHOG_PROJECT_TOKEN) return ExternalDeletionStatus.NOT_APPLICABLE;
  if (!env.POSTHOG_PROJECT_ID || !env.POSTHOG_PERSON_DELETE_API_KEY) {
    throw new Error("PostHog is collecting events but no person deletion credentials are set");
  }
  const response = await fetch(
    new URL(`/api/projects/${env.POSTHOG_PROJECT_ID}/persons/bulk_delete/`, env.POSTHOG_APP_HOST),
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.POSTHOG_PERSON_DELETE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ distinct_ids: [userId], delete_events: false }),
      signal: AbortSignal.timeout(POSTHOG_PERSON_DELETE_TIMEOUT_MS),
    },
  );
  if (!response.ok) {
    throw new Error(`PostHog person deletion answered with status ${response.status}`);
  }
  return ExternalDeletionStatus.DONE;
};

const EXTERNAL_DELETION_RUNNERS: Record<
  ExternalDeletionService,
  (userId: string) => Promise<SettledDeletionStatus>
> = {
  [ExternalDeletionService.POSTHOG]: deletePosthogPerson,
};

const EXTERNAL_SERVICES = Object.values(ExternalDeletionService);

const describeFailure = (error: unknown): string =>
  (error instanceof Error ? error.message : "Unknown failure").slice(0, ERASURE_ERROR_MAX_LENGTH);

export const requestExternalDeletions = async ({
  userId,
  closureRequestId,
}: {
  userId: string;
  closureRequestId: string;
}): Promise<ErasureStepResult> => {
  if (await isErasureHeld(userId, prisma)) return ERASURE_STEP_RESULT.WAITING;

  await prisma.externalDeletionRequest.createMany({
    data: EXTERNAL_SERVICES.map((service) => ({ closureRequestId, service })),
    skipDuplicates: true,
  });
  const pendingRequests = await prisma.externalDeletionRequest.findMany({
    where: { closureRequestId, status: ExternalDeletionStatus.PENDING },
    select: { id: true, service: true },
  });

  let failedCount = NO_FAILURES;
  for (const { id, service } of pendingRequests) {
    try {
      const status = await EXTERNAL_DELETION_RUNNERS[service](userId);
      await prisma.externalDeletionRequest.update({
        where: { id },
        data: { status, doneAt: new Date(), lastError: null },
      });
    } catch (error) {
      failedCount += 1;
      logger.error(`External deletion at ${service} failed: ${describeFailure(error)}`);
      await prisma.externalDeletionRequest.update({
        where: { id },
        data: { attempts: { increment: 1 }, lastError: describeFailure(error) },
      });
    }
  }
  if (failedCount > NO_FAILURES) {
    throw new Error(`${failedCount} outside services could not be asked to delete`);
  }
  return ERASURE_STEP_RESULT.DONE;
};
