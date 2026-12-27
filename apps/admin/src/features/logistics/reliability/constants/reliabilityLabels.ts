import type { StatusDescription } from "@outfiqe/components";

import type { ReliabilityLevel } from "../api/reliabilitySchemas";

export const RELIABILITY_LEVEL_DESCRIPTION: Record<ReliabilityLevel, StatusDescription> = {
  GOOD: { label: "Watching", tone: "positive" },
  WARNING: { label: "Warned", tone: "neutral" },
  REVIEW: { label: "Needs review", tone: "negative" },
};
