import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useSidebarCollapse } from "./useSidebarCollapse";

const STORAGE_KEY = "sidebar-test";

const stubViewport = (isMobile: boolean) =>
  vi.stubGlobal("matchMedia", () => ({
    matches: isMobile,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

describe("useSidebarCollapse", () => {
  beforeEach(() => {
    window.localStorage.clear();
    stubViewport(false);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("remembers the choice and shares it between sidebars on the page", () => {
    const first = renderHook(() => useSidebarCollapse(STORAGE_KEY));
    const second = renderHook(() => useSidebarCollapse(STORAGE_KEY));

    act(() => first.result.current.toggle());
    expect(first.result.current.collapsed).toBe(true);
    expect(second.result.current.collapsed).toBe(true);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("1");

    act(() => first.result.current.toggle());
    expect(second.result.current.collapsed).toBe(false);
  });

  it("follows a change made in another tab", () => {
    const { result } = renderHook(() => useSidebarCollapse(STORAGE_KEY));

    act(() => {
      window.localStorage.setItem(STORAGE_KEY, "1");
      window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY }));
    });

    expect(result.current.collapsed).toBe(true);
  });

  it("is always collapsed on a small screen", () => {
    stubViewport(true);

    const { result } = renderHook(() => useSidebarCollapse(STORAGE_KEY));

    expect(result.current).toMatchObject({ collapsed: true, isMobile: true });
  });
});
