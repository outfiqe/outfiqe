export const HERO_FOCUS = { MIN: 0, CENTER: 50, MAX: 100 } as const;

export const MAX_HERO_PRODUCTS = 2;

const MAX_STATEMENT_LINES = 2;
const MAX_STATEMENT_LINE_LENGTH = 12;

export type HeroFocusPoint = { focusX: number; focusY: number };

export const toFocusObjectPosition = ({ focusX, focusY }: HeroFocusPoint): string =>
  `${focusX}% ${focusY}%`;

export const splitHeroTitle = (title: string): { firstLine: string; otherLines: string } => {
  const [firstLine = "", ...otherLines] = title.split("\n");
  return { firstLine, otherLines: otherLines.join("\n") };
};

export const isStatementTitle = (title: string): boolean => {
  const lines = title.split("\n");
  return (
    lines.length <= MAX_STATEMENT_LINES &&
    lines.every((line) => line.trim().length <= MAX_STATEMENT_LINE_LENGTH)
  );
};
