import type { InternalAxiosRequestConfig } from "axios";
import axios from "axios";
import { vi } from "vitest";

import { type ApiClient, createApiClient } from "../client";

type RecordedRequest = {
  method?: string;
  url?: string;
  params?: unknown;
  body?: unknown;
  headers: Record<string, unknown>;
};

const OK_STATUS = 200;

const readBody = ({ data }: InternalAxiosRequestConfig): unknown =>
  typeof data === "string" ? JSON.parse(data) : data;

export const recordRequests = (
  responseData: unknown,
): { client: ApiClient; requests: RecordedRequest[] } => {
  const requests: RecordedRequest[] = [];
  const createAxios = axios.create.bind(axios);
  const createSpy = vi.spyOn(axios, "create").mockImplementation((config) =>
    createAxios({
      ...config,
      adapter: async (request) => {
        const { method, url, params, headers } = request;
        requests.push({ method, url, params, body: readBody(request), headers: { ...headers } });
        return {
          data: { success: true, message: "ok", data: responseData },
          status: OK_STATUS,
          statusText: "OK",
          headers: {},
          config: request,
        };
      },
    }),
  );
  const client = createApiClient({ baseURL: "/api" });
  createSpy.mockRestore();
  return { client, requests };
};
