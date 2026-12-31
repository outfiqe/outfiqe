import { HERO_FOCUS, type HeroFocusPoint } from "@outfiqe/utils";

const KEYBOARD_STEP = 2;

const FOCUS_CHANGE_BY_KEY: Record<string, HeroFocusPoint> = {
  ArrowLeft: { focusX: -KEYBOARD_STEP, focusY: 0 },
  ArrowRight: { focusX: KEYBOARD_STEP, focusY: 0 },
  ArrowUp: { focusX: 0, focusY: -KEYBOARD_STEP },
  ArrowDown: { focusX: 0, focusY: KEYBOARD_STEP },
};

const toFocusPercent = (value: number): number =>
  Math.min(HERO_FOCUS.MAX, Math.max(HERO_FOCUS.MIN, Math.round(value)));

type PhotoArea = { left: number; top: number; width: number; height: number };

export const focusPointFromClick = (
  { clientX, clientY }: { clientX: number; clientY: number },
  { left, top, width, height }: PhotoArea,
): HeroFocusPoint => ({
  focusX: toFocusPercent(((clientX - left) / width) * HERO_FOCUS.MAX),
  focusY: toFocusPercent(((clientY - top) / height) * HERO_FOCUS.MAX),
});

export const focusPointFromKey = (
  key: string,
  { focusX, focusY }: HeroFocusPoint,
): HeroFocusPoint | null => {
  const change = FOCUS_CHANGE_BY_KEY[key];
  if (!change) return null;
  return {
    focusX: toFocusPercent(focusX + change.focusX),
    focusY: toFocusPercent(focusY + change.focusY),
  };
};
