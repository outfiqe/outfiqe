import type { BrowserOptions } from "@sentry/nextjs";

type SentryDataCollection = NonNullable<BrowserOptions["dataCollection"]>;

const HEADERS_IDENTIFYING_A_PERSON = ["forwarded", "-ip", "remote-", "via", "-user"];

// Sentry collects user details, cookies, request bodies and query data unless each is turned off.
export const SENTRY_DATA_COLLECTION: SentryDataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: {
    request: { deny: HEADERS_IDENTIFYING_A_PERSON },
    response: { deny: HEADERS_IDENTIFYING_A_PERSON },
  },
  httpBodies: [],
  urlQueryParams: { deny: HEADERS_IDENTIFYING_A_PERSON },
  genAI: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  graphQL: { document: false, variables: false },
};
