import path from "node:path";

import { config as loadEnvFile } from "dotenv";
import { defineConfig } from "vitest/config";

import { INTEGRATION_WORKER_COUNT } from "./src/testing/integration/worker-pool.js";

const parsedTestEnv =
  loadEnvFile({ path: path.resolve(import.meta.dirname, ".env.test") }).parsed ?? {};
const testDatabaseUrl = parsedTestEnv.TEST_DATABASE_URL ?? process.env.TEST_DATABASE_URL;

const SANDBOX_ENV_OVERRIDES_PREVENTING_REAL_EXTERNAL_SERVICE_CALLS_IN_TESTS = {
  MAIL_FROM: "noreply@example.com",
  OPS_NOTIFICATION_EMAIL: "ops@example.com",
  SMTP_HOST: "",
  SMTP_USER: "",
  SMTP_PASS: "",
  ESEWA_SECRET_KEY: "8gBm/:&EnhH.1/q",
  KHALTI_SECRET_KEY: "KHALTI_TEST_SECRET_KEY_NOT_SET",
  PASSWORD_BREACH_CHECK_ENABLED: "false",
  CAPTCHA_ENABLED: "false",
  GOOGLE_CLIENT_ID: "GOOGLE_CLIENT_ID_NOT_SET",
  GOOGLE_CLIENT_SECRET: "GOOGLE_CLIENT_SECRET_NOT_SET",
  FACEBOOK_APP_ID: "FACEBOOK_APP_ID_NOT_SET",
  FACEBOOK_APP_SECRET: "FACEBOOK_APP_SECRET_NOT_SET",
};

const DISK_FLOOR_DISABLED_SO_RESULTS_DO_NOT_DEPEND_ON_THE_HOST_DISK = {
  UPLOADS_MIN_FREE_DISK_MEGABYTES: "0",
};

const definedProcessEnv = Object.fromEntries(
  Object.entries(process.env).filter(
    (entry): entry is [string, string] =>
      entry[1] !== undefined &&
      !(entry[0] in SANDBOX_ENV_OVERRIDES_PREVENTING_REAL_EXTERNAL_SERVICE_CALLS_IN_TESTS),
  ),
);

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      reportOnFailure: true,
      include: ["src/**/*.ts"],
      exclude: [
        "src/**/*.test.ts",
        "src/**/*.types.ts",
        "src/testing/integration/**",
        "src/generated/**",
        "src/index.ts",
        "src/instrument.ts",
      ],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
      },
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["src/**/*.test.ts"],
          exclude: ["src/**/*.integration.test.ts"],
          environment: "node",
          sequence: { groupOrder: 0 },
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["src/**/*.integration.test.ts"],
          environment: "node",
          sequence: { groupOrder: 1 },
          env: {
            ...definedProcessEnv,
            ...parsedTestEnv,
            ...(testDatabaseUrl ? { DATABASE_URL: testDatabaseUrl } : {}),
            ...SANDBOX_ENV_OVERRIDES_PREVENTING_REAL_EXTERNAL_SERVICE_CALLS_IN_TESTS,
            ...DISK_FLOOR_DISABLED_SO_RESULTS_DO_NOT_DEPEND_ON_THE_HOST_DISK,
          },
          setupFiles: [
            "./src/testing/integration/per-worker-env.ts",
            "./src/testing/integration/setup.ts",
          ],
          globalSetup: ["./src/testing/integration/global-setup.ts"],
          testTimeout: 15000,
          hookTimeout: 30000,
          pool: "forks",
          fileParallelism: true,
          maxWorkers: INTEGRATION_WORKER_COUNT,
        },
      },
    ],
  },
});
