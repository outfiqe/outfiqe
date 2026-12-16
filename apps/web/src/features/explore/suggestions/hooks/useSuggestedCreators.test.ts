import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth/context/AuthContext";

import { exploreFeedApi } from "../../feed/api/exploreFeedApi";
import { useSuggestedCreators } from "./useSuggestedCreators";

vi.mock("@/features/auth/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../../feed/api/exploreFeedApi", () => ({
  exploreFeedApi: { suggestedCreators: vi.fn() },
}));

const mockAuth = (overrides: {
  isAuthenticated: boolean;
  isAuthResolved: boolean;
  isWorkAccount: boolean;
}) => {
  vi.mocked(useAuth).mockReturnValue(overrides as ReturnType<typeof useAuth>);
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(exploreFeedApi.suggestedCreators).mockResolvedValue([]);
});

describe("useSuggestedCreators", () => {
  it("fetches suggestions for an authenticated shopper viewer", async () => {
    mockAuth({ isAuthenticated: true, isAuthResolved: true, isWorkAccount: false });

    renderHook(() => useSuggestedCreators(), { wrapper: createQueryClientWrapper() });

    await waitFor(() => expect(exploreFeedApi.suggestedCreators).toHaveBeenCalled());
  });

  it("never fetches suggestions for a staff or rider viewer", async () => {
    mockAuth({ isAuthenticated: true, isAuthResolved: true, isWorkAccount: true });

    renderHook(() => useSuggestedCreators(), { wrapper: createQueryClientWrapper() });

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(exploreFeedApi.suggestedCreators).not.toHaveBeenCalled();
  });

  it("does not fetch before auth has resolved", async () => {
    mockAuth({ isAuthenticated: false, isAuthResolved: false, isWorkAccount: false });

    renderHook(() => useSuggestedCreators(), { wrapper: createQueryClientWrapper() });

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(exploreFeedApi.suggestedCreators).not.toHaveBeenCalled();
  });

  it("does not fetch for a signed-out visitor", async () => {
    mockAuth({ isAuthenticated: false, isAuthResolved: true, isWorkAccount: false });

    renderHook(() => useSuggestedCreators(), { wrapper: createQueryClientWrapper() });

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(exploreFeedApi.suggestedCreators).not.toHaveBeenCalled();
  });
});
