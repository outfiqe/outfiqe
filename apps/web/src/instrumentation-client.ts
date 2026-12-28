import * as Sentry from "@sentry/nextjs";

import { initAnalytics } from "@/features/analytics/utils/analyticsClient";
import { APP_ENV } from "@/shared/lib/appEnv";
import { SENTRY_DATA_COLLECTION } from "@/shared/lib/sentryDataCollection";

const SENTRY_TRACES_SAMPLE_RATE = 0.2;

if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    environment: APP_ENV,
    tracesSampleRate: SENTRY_TRACES_SAMPLE_RATE,
    dataCollection: SENTRY_DATA_COLLECTION,
  });
}

initAnalytics();
