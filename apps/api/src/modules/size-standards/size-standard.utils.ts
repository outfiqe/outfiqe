import type { TrackedValue } from "#modules/brand-activity/brand-activity.types.js";

import type { SIZE_STANDARD_ACTIVITY_FIELDS } from "./size-standard.constants.js";
import type { SizeStandardView } from "./size-standard.types.js";

export const toSizeStandardActivityState = ({
  name,
  labels,
}: Pick<SizeStandardView, "name" | "labels">): Record<
  (typeof SIZE_STANDARD_ACTIVITY_FIELDS)[number],
  TrackedValue
> => ({ name, labels: labels.map(({ label }) => label) });
