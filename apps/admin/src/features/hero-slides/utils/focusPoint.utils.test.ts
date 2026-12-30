import { describe, expect, it } from "vitest";

import { focusPointFromClick, focusPointFromKey } from "./focusPoint.utils";

const PHOTO_AREA = { left: 100, top: 50, width: 400, height: 200 };

describe("focusPointFromClick", () => {
  it("turns a click into a percentage of the photo", () => {
    expect(focusPointFromClick({ clientX: 340, clientY: 100 }, PHOTO_AREA)).toEqual({
      focusX: 60,
      focusY: 25,
    });
  });

  it("stays inside the photo when the click lands on its edge", () => {
    expect(focusPointFromClick({ clientX: 99, clientY: 251 }, PHOTO_AREA)).toEqual({
      focusX: 0,
      focusY: 100,
    });
  });
});

describe("focusPointFromKey", () => {
  it.each([
    ["ArrowLeft", { focusX: 48, focusY: 50 }],
    ["ArrowRight", { focusX: 52, focusY: 50 }],
    ["ArrowUp", { focusX: 50, focusY: 48 }],
    ["ArrowDown", { focusX: 50, focusY: 52 }],
  ])("%s moves the spot a small step", (key, expected) => {
    expect(focusPointFromKey(key, { focusX: 50, focusY: 50 })).toEqual(expected);
  });

  it("stops at the edge of the photo", () => {
    expect(focusPointFromKey("ArrowUp", { focusX: 50, focusY: 1 })).toEqual({
      focusX: 50,
      focusY: 0,
    });
  });

  it("ignores other keys", () => {
    expect(focusPointFromKey("Tab", { focusX: 50, focusY: 50 })).toBeNull();
  });
});
