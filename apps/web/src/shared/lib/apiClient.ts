import { ApiClientError, createApiClient } from "@outfiqe/client";

const client = createApiClient({ baseURL: "/api" });

export const {
  setAccessToken,
  getAccessToken,
  setUnauthorizedHandler,
  setSuspendedHandler,
  setAgreementRequiredHandler,
  setAccountSetupRequiredHandler,
  waitForSession,
} = client;
export const apiClient = client;
export { ApiClientError };
export type { AgreementRequiredDetails, SuspendedAccountDetails } from "@outfiqe/client";
