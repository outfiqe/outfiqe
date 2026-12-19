import type { ApiErrorEnvelope, ApiSuccessEnvelope, PendingPolicyDocument } from "@outfiqe/types";
import type { AxiosError } from "axios";
import axios, { type AxiosRequestConfig, type InternalAxiosRequestConfig } from "axios";

import { ApiClientError } from "../errors";
import { isSessionRejected } from "./sessionRefresh";

type RequestOptions = AxiosRequestConfig & { skipAuthRetry?: boolean };
type RetriableConfig = InternalAxiosRequestConfig & { skipAuthRetry?: boolean; _retried?: boolean };

const CSRF_TOKEN_COOKIE_NAME = "csrf_token";
const CSRF_TOKEN_HEADER_NAME = "X-CSRF-Token";
const ACCOUNT_SUSPENDED_CODE = "ACCOUNT_SUSPENDED";
const AGREEMENT_REQUIRED_CODE = "AGREEMENT_REQUIRED";
const ACCOUNT_SETUP_REQUIRED_CODE = "ACCOUNT_SETUP_REQUIRED";
const FORBIDDEN_STATUS = 403;

export type AgreementRequiredDetails = { pendingDocuments: PendingPolicyDocument[] };
type AgreementRequiredHandler = (details: AgreementRequiredDetails) => void;

const isAgreementRequiredDetails = (value: unknown): value is AgreementRequiredDetails =>
  typeof value === "object" &&
  value !== null &&
  "pendingDocuments" in value &&
  Array.isArray(value.pendingDocuments);

export type SuspendedAccountDetails = { reason: string; expiresAt: string | null };
type SuspendedHandler = (details: SuspendedAccountDetails) => void;

const isSuspendedAccountDetails = (value: unknown): value is SuspendedAccountDetails =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as { reason?: unknown }).reason === "string";

const getCsrfTokenFromCookie = (): string | undefined => {
  if (typeof document === "undefined") return undefined;
  const match = document.cookie.match(new RegExp(`(?:^|; )${CSRF_TOKEN_COOKIE_NAME}=([^;]*)`));
  const rawValue = match?.at(1);
  return rawValue ? decodeURIComponent(rawValue) : undefined;
};

export type CreateApiClientOptions = {
  baseURL: string;
  refreshPath?: string;
  sessionPath?: string;
};

export const createApiClient = ({
  baseURL,
  refreshPath = "/auth/refresh",
  sessionPath = "/auth/session",
}: CreateApiClientOptions) => {
  let accessToken: string | null = null;
  let pendingSession: Promise<void> | null = null;
  let unauthorizedHandler: (() => void) | null = null;
  let suspendedHandler: SuspendedHandler | null = null;
  let agreementRequiredHandler: AgreementRequiredHandler | null = null;
  let accountSetupRequiredHandler: (() => void) | null = null;
  let refreshPromise: Promise<string> | null = null;

  const setAccessToken = (token: string | null): void => {
    accessToken = token;
  };

  const getAccessToken = (): string | null => accessToken;

  const setUnauthorizedHandler = (handler: (() => void) | null): void => {
    unauthorizedHandler = handler;
  };

  const setSuspendedHandler = (handler: SuspendedHandler | null): void => {
    suspendedHandler = handler;
  };

  const setAgreementRequiredHandler = (handler: AgreementRequiredHandler | null): void => {
    agreementRequiredHandler = handler;
  };

  const setAccountSetupRequiredHandler = (handler: (() => void) | null): void => {
    accountSetupRequiredHandler = handler;
  };

  const http = axios.create({ baseURL, withCredentials: true });

  const waitForSession = (sessionRequest: Promise<unknown>): void => {
    const trackedSession = sessionRequest.then(
      () => undefined,
      () => undefined,
    );
    pendingSession = trackedSession;
    void trackedSession.then(() => {
      if (pendingSession === trackedSession) pendingSession = null;
    });
  };

  http.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
    const isSessionRequest = config.url === sessionPath || config.url === refreshPath;
    if (!accessToken && pendingSession && !isSessionRequest) {
      await pendingSession;
    }
    if (accessToken) {
      config.headers.set("Authorization", `Bearer ${accessToken}`);
    }
    const csrfToken = getCsrfTokenFromCookie();
    if (csrfToken) {
      config.headers.set(CSRF_TOKEN_HEADER_NAME, csrfToken);
    }
    return config;
  });

  const refreshAccessToken = async (): Promise<string> => {
    if (!refreshPromise) {
      const csrfToken = getCsrfTokenFromCookie();
      refreshPromise = axios
        .post<ApiSuccessEnvelope<{ accessToken: string }>>(
          `${baseURL}${refreshPath}`,
          {},
          {
            withCredentials: true,
            ...(csrfToken ? { headers: { [CSRF_TOKEN_HEADER_NAME]: csrfToken } } : {}),
          },
        )
        .then((res) => {
          accessToken = res.data.data.accessToken;
          return accessToken;
        })
        .finally(() => {
          refreshPromise = null;
        });
    }

    return refreshPromise;
  };

  http.interceptors.response.use(
    (res) => res,
    async (error: AxiosError<ApiErrorEnvelope>) => {
      const config: RetriableConfig | undefined = error.config;

      if (error.response?.status === 401 && config && !config._retried && !config.skipAuthRetry) {
        config._retried = true;
        try {
          await refreshAccessToken();
          return http(config);
        } catch (refreshError) {
          if (isSessionRejected(refreshError)) {
            accessToken = null;
            unauthorizedHandler?.();
          }
        }
      }

      const { message, code, details } = error.response?.data ?? {};

      if (code === ACCOUNT_SUSPENDED_CODE && isSuspendedAccountDetails(details)) {
        suspendedHandler?.(details);
      }

      const isGatedByAgreement =
        code === AGREEMENT_REQUIRED_CODE && error.response?.status === FORBIDDEN_STATUS;
      if (isGatedByAgreement && isAgreementRequiredDetails(details)) {
        agreementRequiredHandler?.(details);
      }

      if (code === ACCOUNT_SETUP_REQUIRED_CODE && error.response?.status === FORBIDDEN_STATUS) {
        accountSetupRequiredHandler?.();
      }

      throw new ApiClientError(
        message ?? error.message ?? "Request failed",
        code ?? "UNKNOWN_ERROR",
        details,
        error.response?.status,
      );
    },
  );

  const get = async <T>(path: string, options?: RequestOptions): Promise<ApiSuccessEnvelope<T>> => {
    const res = await http.get<ApiSuccessEnvelope<T>>(path, options);
    return res.data;
  };

  const getBlob = async (path: string, options?: RequestOptions): Promise<Blob> => {
    const res = await http.get<Blob>(path, { ...options, responseType: "blob" });
    return res.data;
  };

  const post = async <T>(
    path: string,
    body?: unknown,
    options?: RequestOptions,
  ): Promise<ApiSuccessEnvelope<T>> => {
    const res = await http.post<ApiSuccessEnvelope<T>>(path, body, options);
    return res.data;
  };

  const patch = async <T>(
    path: string,
    body?: unknown,
    options?: RequestOptions,
  ): Promise<ApiSuccessEnvelope<T>> => {
    const res = await http.patch<ApiSuccessEnvelope<T>>(path, body, options);
    return res.data;
  };

  const put = async <T>(
    path: string,
    body?: unknown,
    options?: RequestOptions,
  ): Promise<ApiSuccessEnvelope<T>> => {
    const res = await http.put<ApiSuccessEnvelope<T>>(path, body, options);
    return res.data;
  };

  const del = async <T>(path: string, options?: RequestOptions): Promise<ApiSuccessEnvelope<T>> => {
    const res = await http.delete<ApiSuccessEnvelope<T>>(path, options);
    return res.data;
  };

  return {
    get,
    getBlob,
    post,
    patch,
    put,
    del,
    setAccessToken,
    getAccessToken,
    setUnauthorizedHandler,
    setSuspendedHandler,
    setAgreementRequiredHandler,
    setAccountSetupRequiredHandler,
    waitForSession,
    refresh: refreshAccessToken,
  };
};

export type ApiClient = ReturnType<typeof createApiClient>;
