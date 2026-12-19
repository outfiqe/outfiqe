import { sendEmail } from "#lib/email.utils.js";
import logger from "#lib/winston.utils.js";
import { describeError } from "#redis/redis.utils.js";

type ApplicantEmail = { to: string; subject: string; body: string; html: string };

export const runAfterCommit = async (
  description: string,
  sideEffect: () => Promise<unknown>,
): Promise<void> => {
  try {
    await sideEffect();
  } catch (error) {
    logger.error(`Muse application ${description} failed: ${describeError(error)}`);
  }
};

export const emailApplicant = async (
  applicationId: string,
  email: ApplicantEmail,
): Promise<void> => {
  const isDelivered = await sendEmail(email);
  if (!isDelivered) {
    logger.error(`Muse application ${applicationId}: email "${email.subject}" was not delivered`);
  }
};
