import { defineConfig } from "vitest/config";

const COVERAGE_THRESHOLD = 80;

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      include: [
        "src/uuid/index.ts",
        "src/hero-slide/index.ts",
        "src/cursor-page/index.ts",
        "src/order-tracking/orderTrackingStage.ts",
        "src/email-logo/index.ts",
        "src/notifications/isExternalNotificationPath.ts",
        "src/notifications/brandStaffAlertCopy.ts",
        "src/post-layout/index.ts",
        "src/product-audience/index.ts",
        "src/look-category/index.ts",
        "src/platform-access/index.ts",
        "src/user-role/index.ts",
        "src/outfit-slots/index.ts",
        "src/size-fit/index.ts",
        "src/brand-verification/index.ts",
        "src/pickup-readiness/index.ts",
        "src/size-fit/fitRangeDraft.ts",
        "src/size-fit/sizeChartWarnings.ts",
        "src/logistics-codes/index.ts",
        "src/phone/index.ts",
        "src/order-reference/index.ts",
        "src/order-notification-copy/index.ts",
        "src/redirect/index.ts",
        "src/platform-commission/index.ts",
        "src/policy-documents/index.ts",
        "src/policy-markup/index.ts",
        "src/muse-application/index.ts",
        "src/money/index.ts",
        "src/tenant/index.ts",
      ],
      thresholds: {
        lines: COVERAGE_THRESHOLD,
        functions: COVERAGE_THRESHOLD,
        branches: COVERAGE_THRESHOLD,
        statements: COVERAGE_THRESHOLD,
      },
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["src/**/*.test.ts"],
        },
      },
    ],
  },
});
