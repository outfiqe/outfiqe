import "./load-env.js";

import { z } from "zod";

import { isOnReservedTenantSubdomain } from "#lib/admin-url.utils.js";
import logger from "#lib/winston.utils.js";

const JWT_SECRET_MIN_LENGTH = 32;
const ORIGIN_SECRET_MIN_LENGTH = 32;
const DEFAULT_UPLOADS_MIN_FREE_DISK_MEGABYTES = 4096;

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]),
    APP_ENV: z.enum(["local", "dev", "prod"]),
    PROCESS_ROLE: z.enum(["all", "api", "worker", "scheduler"]),
    PORT: z.coerce.number(),
    DATABASE_URL: z.string().min(1),
    DIRECT_DATABASE_URL: z.string().min(1).optional(),
    DATABASE_POOL_MAX: z.coerce.number().int().positive(),
    JWT_SECRET: z
      .string()
      .min(
        JWT_SECRET_MIN_LENGTH,
        `JWT_SECRET must be at least ${JWT_SECRET_MIN_LENGTH} characters`,
      ),
    JWT_ACCESS_TTL: z.string().min(1),
    JWT_REFRESH_TTL: z.string().min(1),
    MAIL_FROM: z.email(),
    OPS_NOTIFICATION_EMAIL: z.email(),
    RESEND_API_KEY: z.string().optional(),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().positive().optional(),
    SMTP_SECURE: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional(),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    FRONTEND_URL: z.url(),
    WEB_REVALIDATE_SECRET: z.string().min(1).optional(),
    ADMIN_URL: z.url(),
    ALLOWED_ORIGINS: z
      .string()
      .min(1)
      .transform((value) => value.split(",").map((origin) => origin.trim())),
    ADMIN_BOOTSTRAP_EMAIL: z.email().optional(),
    ADMIN_BOOTSTRAP_PASSWORD: z.string().min(1).optional(),
    ADMIN_BOOTSTRAP_PHONE: z.string().min(1).optional(),
    STORAGE_DRIVER: z.enum(["local"]),
    UPLOADS_DIR: z.string().min(1),
    UPLOADS_MIN_FREE_DISK_MEGABYTES: z.coerce
      .number()
      .int()
      .nonnegative()
      .default(DEFAULT_UPLOADS_MIN_FREE_DISK_MEGABYTES),
    MODERATION_RECORD_RETENTION_DAYS: z.coerce.number().int().positive().optional(),
    API_PUBLIC_URL: z.url(),
    TENANT_BASE_DOMAIN: z.string().min(1),
    REDIS_URL: z.string().min(1),
    ESEWA_PRODUCT_CODE: z.string().min(1),
    ESEWA_SECRET_KEY: z.string().min(1),
    ESEWA_BASE_URL: z.url(),
    ESEWA_STATUS_URL: z.url(),
    KHALTI_BASE_URL: z.url(),
    KHALTI_SECRET_KEY: z.string().min(1),
    PASSWORD_BREACH_CHECK_ENABLED: z.stringbool(),
    CAPTCHA_ENABLED: z.stringbool(),
    TAG_REVIEW_ENABLED: z.stringbool().default(false),
    TURNSTILE_SECRET_KEY: z.string().min(1),
    ORIGIN_SECRET: z.string().min(ORIGIN_SECRET_MIN_LENGTH).optional(),
    OAUTH_REDIRECT_BASE_URL: z.url(),
    GOOGLE_CLIENT_ID: z.string().min(1),
    GOOGLE_CLIENT_SECRET: z.string().min(1),
    FACEBOOK_APP_ID: z.string().min(1),
    FACEBOOK_APP_SECRET: z.string().min(1),
    BANK_ACCOUNT_ENCRYPTION_KEY: z
      .string()
      .regex(/^[0-9a-f]{64}$/i, "BANK_ACCOUNT_ENCRYPTION_KEY must be exactly 64 hex characters"),
    VAPID_PUBLIC_KEY: z.string().min(1).optional(),
    VAPID_PRIVATE_KEY: z.string().min(1).optional(),
    VAPID_SUBJECT: z.string().min(1).optional(),
    POSTHOG_PROJECT_TOKEN: z.string().min(1).optional(),
    POSTHOG_HOST: z.url().default("https://us.i.posthog.com"),
    POSTHOG_APP_HOST: z.url().default("https://us.posthog.com"),
    POSTHOG_PROJECT_ID: z
      .string()
      .regex(/^\d+$/, "POSTHOG_PROJECT_ID must be the numeric PostHog project id")
      .optional(),
    POSTHOG_QUERY_API_KEY: z.string().min(1).optional(),
    POSTHOG_PERSON_DELETE_API_KEY: z.string().min(1).optional(),
  })
  .refine(
    ({ ADMIN_URL, TENANT_BASE_DOMAIN }) =>
      !isOnReservedTenantSubdomain(ADMIN_URL, TENANT_BASE_DOMAIN),
    {
      path: ["ADMIN_URL"],
      message:
        "ADMIN_URL must not sit on a reserved subdomain of TENANT_BASE_DOMAIN; use the bare base domain",
    },
  );

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  logger.error(`Invalid environment variables: ${JSON.stringify(z.treeifyError(parsed.error))}`);
  process.exit(1);
}

export const env = parsed.data;
