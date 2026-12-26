import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiClientError } from "../errors";
import { createApiClient } from "./index";

const failWith = (status: number, code: string) => {
  axios.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    throw new AxiosError("Request failed", String(status), config, undefined, {
      status,
      statusText: "",
      headers: {},
      config,
      data: { success: false, code, message: "Not allowed." },
    });
  };
};

describe("account setup handler", () => {
  const originalAdapter = axios.defaults.adapter;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    axios.defaults.adapter = originalAdapter;
  });

  it("navigates through the handler on a 403 ACCOUNT_SETUP_REQUIRED and still rejects", async () => {
    failWith(403, "ACCOUNT_SETUP_REQUIRED");
    const client = createApiClient({ baseURL: "/api" });
    const handler = vi.fn();
    client.setAccountSetupRequiredHandler(handler);

    await expect(client.post("/cart/items", {})).rejects.toBeInstanceOf(ApiClientError);

    expect(handler).toHaveBeenCalledOnce();
  });

  it("ignores other forbidden errors", async () => {
    failWith(403, "FORBIDDEN");
    const client = createApiClient({ baseURL: "/api" });
    const handler = vi.fn();
    client.setAccountSetupRequiredHandler(handler);

    await expect(client.get("/wishlist")).rejects.toBeInstanceOf(ApiClientError);

    expect(handler).not.toHaveBeenCalled();
  });

  it("does nothing when no handler is registered", async () => {
    failWith(403, "ACCOUNT_SETUP_REQUIRED");
    const client = createApiClient({ baseURL: "/api" });

    await expect(client.get("/wishlist")).rejects.toMatchObject({ code: "ACCOUNT_SETUP_REQUIRED" });
  });
});
