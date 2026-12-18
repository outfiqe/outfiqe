import { toPlainWords } from "@/features/crm/utils/format.utils";

import type { ChangeValue } from "../api/brandActivitySchemas";
import { AREA_LABEL, ATTEMPT_LABEL, NO_VALUE_LABEL } from "../constants/brandActivity.constants";

export const toActivityActionLabel = (action: string): string => toPlainWords(action);

export const toAreaLabel = (area: string): string => AREA_LABEL[area] ?? toPlainWords(area);

export const toChangeFieldLabel = (fieldName: string): string =>
  toPlainWords(fieldName.replace(/([A-Z])/g, "_$1"));

export const formatChangeValue = (value: ChangeValue): string => {
  if (value === null || value === "") return NO_VALUE_LABEL;
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
};

export const describeRefusedAttempt = (attemptedPermission: string | null): string => {
  if (attemptedPermission === null) return "was refused";
  return ATTEMPT_LABEL[attemptedPermission] ?? `was refused: ${attemptedPermission}`;
};
