import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useResendCooldown } from "./useResendCooldown";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("useResendCooldown", () => {
  it("counts down once started and stops at zero", () => {
    const { result } = renderHook(() => useResendCooldown());
    expect(result.current.isCoolingDown).toBe(false);

    act(() => result.current.startCooldown(3));
    expect(result.current.secondsLeft).toBe(3);

    act(() => vi.advanceTimersByTime(2_000));
    expect(result.current.secondsLeft).toBe(1);

    act(() => vi.advanceTimersByTime(5_000));
    expect(result.current.secondsLeft).toBe(0);
    expect(result.current.isCoolingDown).toBe(false);
  });
});
