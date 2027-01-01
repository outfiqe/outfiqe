import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { waitForAnimationFrame } from "../testing/setup";
import { useHeaderCondense } from "./useHeaderCondense";

const scrollTo = async (scrollY: number) => {
  vi.stubGlobal("scrollY", scrollY);
  await act(async () => {
    window.dispatchEvent(new Event("scroll"));
    window.dispatchEvent(new Event("scroll"));
    await waitForAnimationFrame();
  });
};

describe("useHeaderCondense", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("condenses after scrolling and opens again at the top", async () => {
    const { result } = renderHook(() => useHeaderCondense());
    expect(result.current).toBe(false);

    await scrollTo(50);
    expect(result.current).toBe(true);

    await scrollTo(0);
    expect(result.current).toBe(false);
  });

  it("never condenses when it is turned off", async () => {
    const { result } = renderHook(() => useHeaderCondense(8, false));

    await scrollTo(50);

    expect(result.current).toBe(false);
  });
});
