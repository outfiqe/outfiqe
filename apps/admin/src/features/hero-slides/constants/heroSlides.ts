import type { RadioOption } from "@outfiqe/design-system";
import type { HeroTitleTone } from "@outfiqe/types";

export const HERO_SLIDES_QUERY_KEY = ["admin-hero-slides"];

export const TITLE_TONE_OPTIONS: RadioOption<HeroTitleTone>[] = [
  {
    value: "LIGHT",
    label: "White title",
    description: "Works on most photos. The left side is darkened a little so it stays readable.",
  },
  {
    value: "DARK_FIRST_LINE",
    label: "Dark first line, white second line",
    description: "For photos that are bright at the top left. Phones still show a white title.",
  },
];
