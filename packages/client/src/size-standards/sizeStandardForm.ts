import { z } from "zod";

export const SIZE_STANDARD_LIMIT = {
  NAME_MAX_LENGTH: 60,
  LABEL_MAX_LENGTH: 12,
  MAX_SIZES: 20,
} as const;

export const SIZE_STANDARD_TEMPLATES = [
  { name: "Letter sizes", labels: ["XS", "S", "M", "L", "XL", "XXL"] },
  { name: "Waist sizes", labels: ["26", "28", "30", "32", "34", "36", "38", "40"] },
  { name: "Free size", labels: ["Free size"] },
] as const;

export type SizeStandardTemplate = (typeof SIZE_STANDARD_TEMPLATES)[number];

export const SIZE_LABEL_MOVE_STEP = {
  EARLIER: -1,
  LATER: 1,
} as const;

const FIRST_POSITION = 0;
const SIZE_LABEL_SEPARATOR = " · ";

const toComparableLabel = (label: string): string => label.trim().toLocaleLowerCase();

export const containsSizeLabel = (labels: string[], candidate: string): boolean =>
  labels.some((label) => toComparableLabel(label) === toComparableLabel(candidate));

export const hasRepeatedSizeLabels = (labels: string[]): boolean =>
  new Set(labels.map(toComparableLabel)).size !== labels.length;

export const moveSizeLabel = (labels: string[], fromPosition: number, step: number): string[] => {
  const toPosition = fromPosition + step;
  const movingLabel = labels[fromPosition];
  if (movingLabel === undefined || toPosition < FIRST_POSITION || toPosition >= labels.length) {
    return labels;
  }
  const otherLabels = labels.filter((_label, position) => position !== fromPosition);
  return [...otherLabels.slice(0, toPosition), movingLabel, ...otherLabels.slice(toPosition)];
};

export const summarizeSizeLabels = (labels: { label: string }[]): string =>
  labels.map(({ label }) => label).join(SIZE_LABEL_SEPARATOR);

export const sizeLabelSchema = z
  .string()
  .trim()
  .min(1, "Type a size")
  .max(
    SIZE_STANDARD_LIMIT.LABEL_MAX_LENGTH,
    `Keep each size to ${SIZE_STANDARD_LIMIT.LABEL_MAX_LENGTH} characters or fewer`,
  );

export const sizeStandardFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Give this size standard a name")
    .max(
      SIZE_STANDARD_LIMIT.NAME_MAX_LENGTH,
      `Keep the name to ${SIZE_STANDARD_LIMIT.NAME_MAX_LENGTH} characters or fewer`,
    ),
  labels: z
    .array(sizeLabelSchema)
    .min(1, "Add at least one size")
    .max(
      SIZE_STANDARD_LIMIT.MAX_SIZES,
      `A size standard can have up to ${SIZE_STANDARD_LIMIT.MAX_SIZES} sizes`,
    )
    .refine((labels) => !hasRepeatedSizeLabels(labels), {
      message: "Each size can only appear once",
    }),
});
