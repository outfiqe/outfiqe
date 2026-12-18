import { z } from "zod";

import { AREA_NAME_MAX_LENGTH } from "../constants/location.constants";

export const areaNameFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter a name for the area.")
    .max(AREA_NAME_MAX_LENGTH, `Use at most ${AREA_NAME_MAX_LENGTH} characters.`),
});
export type AreaNameFormValues = z.infer<typeof areaNameFormSchema>;

export const EMPTY_AREA_NAME_FORM: AreaNameFormValues = { name: "" };
