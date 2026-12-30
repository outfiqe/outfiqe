import type { HeroFocusPoint } from "@outfiqe/utils";
import type { KeyboardEvent, MouseEvent } from "react";

import { focusPointFromClick, focusPointFromKey } from "../utils/focusPoint.utils";

const KEYBOARD_CLICK_DETAIL = 0;

type HeroFocusPickerProps = HeroFocusPoint & {
  imageUrl: string;
  onChange: (focusPoint: HeroFocusPoint) => void;
};

export const HeroFocusPicker = ({ imageUrl, focusX, focusY, onChange }: HeroFocusPickerProps) => {
  const pickClickedSpot = (event: MouseEvent<HTMLButtonElement>) => {
    if (event.detail === KEYBOARD_CLICK_DETAIL) return;
    onChange(focusPointFromClick(event, event.currentTarget.getBoundingClientRect()));
  };

  const nudgeSpot = (event: KeyboardEvent<HTMLButtonElement>) => {
    const nextFocusPoint = focusPointFromKey(event.key, { focusX, focusY });
    if (!nextFocusPoint) return;
    event.preventDefault();
    onChange(nextFocusPoint);
  };

  return (
    <div>
      <p className="text-xs text-muted-foreground">
        Click the most important spot, usually the face. Arrow keys move it too.
      </p>
      <button
        type="button"
        onClick={pickClickedSpot}
        onKeyDown={nudgeSpot}
        aria-label={`Most important spot: ${focusX}% from the left, ${focusY}% from the top`}
        className="relative mt-2 block w-full cursor-crosshair overflow-hidden rounded-lg border border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <img src={imageUrl} alt="" className="block w-full" />
        <span
          aria-hidden
          className="absolute size-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary/50 shadow-lg"
          style={{ left: `${focusX}%`, top: `${focusY}%` }}
        />
      </button>
    </div>
  );
};
