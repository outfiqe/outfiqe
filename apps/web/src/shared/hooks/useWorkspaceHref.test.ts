import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth";
import { ADMIN_URL } from "@/features/auth/utils/getDefaultRoute";

import { useTenantHost } from "./useTenantHost";
import { useWorkspaceHref } from "./useWorkspaceHref";

vi.mock("@/features/auth", () => ({ useAuth: vi.fn() }));
vi.mock("./useTenantHost", () => ({ useTenantHost: vi.fn() }));

const mockViewer = ({
  hasCrmAccess = true,
  isStaff = false,
  crmHomeSubdomain = null,
}: {
  hasCrmAccess?: boolean;
  isStaff?: boolean;
  crmHomeSubdomain?: string | null;
}) =>
  vi.mocked(useAuth).mockReturnValue({
    state: { user: { crmHomeSubdomain } },
    hasCrmAccess,
    isStaff,
  } as ReturnType<typeof useAuth>);

describe("useWorkspaceHref", () => {
  beforeEach(() => {
    vi.mocked(useTenantHost).mockReturnValue(false);
  });

  it("is empty for someone without a workspace", () => {
    mockViewer({ hasCrmAccess: false, crmHomeSubdomain: "kastha" });

    expect(renderHook(() => useWorkspaceHref()).result.current).toBeNull();
  });

  it("is empty for Outfiqe staff, who use the admin panel link", () => {
    mockViewer({ isStaff: true, crmHomeSubdomain: "kastha" });

    expect(renderHook(() => useWorkspaceHref()).result.current).toBeNull();
  });

  it("keeps the same-host admin link on a tenant host", () => {
    vi.mocked(useTenantHost).mockReturnValue(true);
    mockViewer({ crmHomeSubdomain: null });

    expect(renderHook(() => useWorkspaceHref()).result.current).toBe(ADMIN_URL);
  });

  it("links to the member's home workspace from anywhere else", () => {
    mockViewer({ crmHomeSubdomain: "kastha" });

    expect(renderHook(() => useWorkspaceHref()).result.current).toMatch(
      /^https?:\/\/kastha\..+\/admin$/,
    );
  });

  it("is empty when the member's home workspace is unknown", () => {
    mockViewer({ crmHomeSubdomain: null });

    expect(renderHook(() => useWorkspaceHref()).result.current).toBeNull();
  });
});
