import nodemailer, { type Transporter } from "nodemailer";

import { IS_DEPLOYED } from "#config/app-env.js";
import { env } from "#config/env.config.js";

import { maskEmailAddress } from "./email-mask.utils.js";
import logger from "./winston.utils.js";

type SendEmailInput = {
  to: string;
  subject: string;
  body: string;
  html?: string;
};

const SMTP_IMPLICIT_TLS_PORT = 465;
const EMAIL_DELIVERY_TIMEOUT_MS = 12_000;
const RESEND_ENDPOINT = "https://api.resend.com/emails";
const EMAIL_DELIVERED = true;
const EMAIL_NOT_DELIVERED = false;

const smtpPort = env.SMTP_PORT ?? SMTP_IMPLICIT_TLS_PORT;

const smtpTransporter =
  env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS
    ? nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: smtpPort,
        secure: env.SMTP_SECURE ?? smtpPort === SMTP_IMPLICIT_TLS_PORT,
        auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
        connectionTimeout: EMAIL_DELIVERY_TIMEOUT_MS,
        greetingTimeout: EMAIL_DELIVERY_TIMEOUT_MS,
        socketTimeout: EMAIL_DELIVERY_TIMEOUT_MS,
      })
    : null;

const deliverViaResend = async ({ to, subject, body, html }: SendEmailInput): Promise<void> => {
  const response = await fetch(RESEND_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: env.MAIL_FROM, to, subject, text: body, html }),
    signal: AbortSignal.timeout(EMAIL_DELIVERY_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Resend responded ${response.status}: ${await response.text()}`);
  }
};

const deliverViaSmtp = async (transporter: Transporter, input: SendEmailInput) => {
  await transporter.sendMail({
    from: env.MAIL_FROM,
    to: input.to,
    subject: input.subject,
    text: input.body,
    html: input.html,
  });
};

const reportMissingTransport = ({ subject }: SendEmailInput): void => {
  logger.error(
    `No email transport configured (RESEND_API_KEY / SMTP_*) — email not sent (subject="${subject}")`,
  );
};

const logToConsoleStub = ({ to, subject, body }: SendEmailInput): void => {
  logger.warn(
    "No email transport configured (RESEND_API_KEY / SMTP_*) — logging the message to the console instead.",
  );
  logger.info(`[email] from=${env.MAIL_FROM} to=${to} subject="${subject}"\n${body}`);
};

const deliver = async (input: SendEmailInput): Promise<boolean> => {
  if (env.RESEND_API_KEY) {
    await deliverViaResend(input);
    return EMAIL_DELIVERED;
  }
  if (smtpTransporter) {
    await deliverViaSmtp(smtpTransporter, input);
    return EMAIL_DELIVERED;
  }
  if (IS_DEPLOYED) {
    reportMissingTransport(input);
    return EMAIL_NOT_DELIVERED;
  }
  logToConsoleStub(input);
  return EMAIL_DELIVERED;
};

export const sendEmail = async (input: SendEmailInput): Promise<boolean> => {
  try {
    return await deliver(input);
  } catch (err) {
    logger.error(
      `Email send failed (to=${maskEmailAddress(input.to)}, subject="${input.subject}"): ${String(err)}`,
    );
    return EMAIL_NOT_DELIVERED;
  }
};
