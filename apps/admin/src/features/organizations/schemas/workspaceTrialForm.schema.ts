import { WORKSPACE_TRIAL_LIMITS } from "@outfiqe/utils";
import { z } from "zod";

import { wholeNumberText } from "@/lib/formFields";

const { MIN_DAYS, MAX_DAYS, MIN_STAFF_SEATS, MAX_STAFF_SEATS, DEFAULT_STAFF_SEATS } =
  WORKSPACE_TRIAL_LIMITS;

const isWithinRange = (raw: string, min: number, max: number): boolean =>
  raw === "" || !/^\d+$/.test(raw) || (Number(raw) >= min && Number(raw) <= max);

export const workspaceTrialFormSchema = z.object({
  days: wholeNumberText("the number of days").refine(
    (raw) => isWithinRange(raw, MIN_DAYS, MAX_DAYS),
    {
      message: `Use between ${MIN_DAYS} and ${MAX_DAYS} days.`,
    },
  ),
  staffSeats: wholeNumberText("the number of staff seats").refine(
    (raw) => isWithinRange(raw, MIN_STAFF_SEATS, MAX_STAFF_SEATS),
    { message: `Use between ${MIN_STAFF_SEATS} and ${MAX_STAFF_SEATS} staff seats.` },
  ),
});
export type WorkspaceTrialFormValues = z.infer<typeof workspaceTrialFormSchema>;

export const EMPTY_WORKSPACE_TRIAL_FORM: WorkspaceTrialFormValues = {
  days: "",
  staffSeats: String(DEFAULT_STAFF_SEATS),
};
