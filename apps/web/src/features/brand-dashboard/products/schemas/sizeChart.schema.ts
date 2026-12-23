import { findFitRangeDraftProblem } from "@outfiqe/utils";
import { z } from "zod";

export const fitRangeDraftSchema = z
  .object({
    minHeightCm: z.string(),
    maxHeightCm: z.string(),
    minWeightKg: z.string(),
    maxWeightKg: z.string(),
  })
  .superRefine((draft, context) => {
    const problem = findFitRangeDraftProblem(draft);
    if (problem) context.addIssue({ code: "custom", message: problem });
  });
