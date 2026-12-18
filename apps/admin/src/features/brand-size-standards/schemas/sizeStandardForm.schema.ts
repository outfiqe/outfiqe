import { z } from "zod";

import {
  MAX_SIZES_PER_STANDARD,
  SIZE_LABEL_MAX_LENGTH,
  SIZE_STANDARD_NAME_MAX_LENGTH,
} from "../constants/sizeStandards.constants";
import { hasRepeatedLabels } from "../utils/sizeStandardEditor.utils";

export const sizeLabelSchema = z
  .string()
  .trim()
  .min(1, "Type a size")
  .max(SIZE_LABEL_MAX_LENGTH, `Keep each size to ${SIZE_LABEL_MAX_LENGTH} characters or fewer`);

export const sizeStandardFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Give this size standard a name")
    .max(
      SIZE_STANDARD_NAME_MAX_LENGTH,
      `Keep the name to ${SIZE_STANDARD_NAME_MAX_LENGTH} characters or fewer`,
    ),
  labels: z
    .array(sizeLabelSchema)
    .min(1, "Add at least one size")
    .max(MAX_SIZES_PER_STANDARD, `A size standard can have up to ${MAX_SIZES_PER_STANDARD} sizes`)
    .refine((labels) => !hasRepeatedLabels(labels), {
      message: "Each size can only appear once",
    }),
});

export type SizeStandardFormValues = z.infer<typeof sizeStandardFormSchema>;
