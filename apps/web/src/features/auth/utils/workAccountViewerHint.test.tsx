import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import {
  rememberViewerIsWorkAccount,
  useWorkAccountViewerHint,
  WORK_ACCOUNT_VIEWER_HINT_KEY,
} from "./workAccountViewerHint";

afterEach(() => {
  localStorage.clear();
});

describe("workAccountViewerHint", () => {
  it("is off for a browser that has never had a staff or rider account sign in", () => {
    const { result } = renderHook(() => useWorkAccountViewerHint());

    expect(result.current).toBe(false);
  });

  it("turns on after a staff or rider account signs in and off again when someone else does", () => {
    rememberViewerIsWorkAccount(true);
    expect(localStorage.getItem(WORK_ACCOUNT_VIEWER_HINT_KEY)).not.toBeNull();
    expect(renderHook(() => useWorkAccountViewerHint()).result.current).toBe(true);

    rememberViewerIsWorkAccount(false);
    expect(localStorage.getItem(WORK_ACCOUNT_VIEWER_HINT_KEY)).toBeNull();
    expect(renderHook(() => useWorkAccountViewerHint()).result.current).toBe(false);
  });
});
