import * as Sentry from "@sentry/nextjs";

import { APP_ENV } from "@/shared/lib/appEnv";
import { SENTRY_DATA_COLLECTION } from "@/shared/lib/sentryDataCollection";

const SENTRY_TRACES_SAMPLE_RATE = 0.2;

export const register = () => {
  if (!process.env.SENTRY_DSN) return;

  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: APP_ENV,
    tracesSampleRate: SENTRY_TRACES_SAMPLE_RATE,
    dataCollection: SENTRY_DATA_COLLECTION,
  });
};

export const onRequestError = Sentry.captureRequestError;
