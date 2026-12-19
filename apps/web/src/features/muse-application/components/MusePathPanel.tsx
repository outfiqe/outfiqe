import { ProgressBar } from "@outfiqe/design-system";
import { Check, Circle } from "lucide-react";
import type { ReactNode } from "react";

import type { MuseEligibility } from "../api/museApplicationSchemas";
import { NUMBER_LOCALE } from "../constants/museApplication.constants";
import { formatMuseDate } from "../utils/museApplicationDates";

type MusePathPanelProps = { eligibility: MuseEligibility };

type CriterionProps = {
  title: string;
  isMet: boolean;
  children: ReactNode;
};

type MeasuredProgressProps = {
  label: string;
  current: number;
  required: number;
  isMet: boolean;
};

const formatCount = (count: number): string => count.toLocaleString(NUMBER_LOCALE);

const StatusMark = ({ isMet }: { isMet: boolean }) => (
  <span
    className={`inline-flex items-center gap-1 text-xs font-medium ${isMet ? "text-foreground" : "text-muted-foreground"}`}
  >
    {isMet ? (
      <Check className="size-3.5" aria-hidden="true" />
    ) : (
      <Circle className="size-3.5" aria-hidden="true" />
    )}
    {isMet ? "Done" : "Not yet"}
  </span>
);

const MeasuredProgress = ({ label, current, required, isMet }: MeasuredProgressProps) => (
  <div className="space-y-1.5">
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-foreground">{label}</span>
      <span className="shrink-0 text-muted-foreground">
        {formatCount(current)} of {formatCount(required)}
        {isMet && " (done)"}
      </span>
    </div>
    <ProgressBar label={label} value={Math.min(current, required)} max={required} />
  </div>
);

const Criterion = ({ title, isMet, children }: CriterionProps) => (
  <li className="space-y-3 py-4">
    <div className="flex items-center justify-between gap-3">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <StatusMark isMet={isMet} />
    </div>
    {children}
  </li>
);

const describeCleanRecord = ({
  met,
  restrictedUntil,
  lastViolationAt,
}: MuseEligibility["criteria"]["cleanRecord"]): string => {
  if (met) return "No active restriction and no recent violation.";
  if (restrictedUntil)
    return `Your account is restricted until ${formatMuseDate(restrictedUntil)}.`;
  if (lastViolationAt) {
    return `A violation on ${formatMuseDate(lastViolationAt)} is still being counted against your record.`;
  }
  return "Your record isn't clear right now.";
};

export const MusePathPanel = ({ eligibility }: MusePathPanelProps) => {
  const { isEligible, audienceMet, criteria } = eligibility;
  const { followers, qualifiedViews, accountAge, activeWeeks, cleanRecord } = criteria;

  return (
    <section
      aria-labelledby="muse-path-heading"
      className="rounded-2xl border border-border bg-card p-6"
    >
      <h2 id="muse-path-heading" className="font-display text-xl font-bold text-foreground">
        Your path to muse
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {isEligible
          ? "You've reached every requirement."
          : "Anyone can post on Outfiqe. Applying to become a muse opens once you reach these requirements."}
      </p>

      <ul className="mt-2 divide-y divide-border">
        <Criterion title="Audience" isMet={audienceMet}>
          <p className="text-sm text-muted-foreground">
            Reach either one. You don&apos;t need both.
          </p>
          <MeasuredProgress
            label="Followers"
            current={followers.current}
            required={followers.required}
            isMet={followers.met}
          />
          <p className="text-center text-xs font-medium uppercase tracking-wide text-muted-foreground">
            or
          </p>
          <MeasuredProgress
            label={`Qualified views in the last ${qualifiedViews.windowDays} days`}
            current={qualifiedViews.current}
            required={qualifiedViews.required}
            isMet={qualifiedViews.met}
          />
        </Criterion>

        <Criterion title="Account age" isMet={accountAge.met}>
          <MeasuredProgress
            label="Days since you joined"
            current={accountAge.currentDays}
            required={accountAge.requiredDays}
            isMet={accountAge.met}
          />
        </Criterion>

        <Criterion title="Posting regularly" isMet={activeWeeks.met}>
          <p className="text-sm text-muted-foreground">
            Posted in {activeWeeks.current} of the last {activeWeeks.windowWeeks} weeks. You need{" "}
            {activeWeeks.required}.
          </p>
          <ProgressBar
            label="Weeks with a post"
            value={Math.min(activeWeeks.current, activeWeeks.required)}
            max={activeWeeks.required}
          />
        </Criterion>

        <Criterion title="Clean record" isMet={cleanRecord.met}>
          <p className="text-sm text-muted-foreground">{describeCleanRecord(cleanRecord)}</p>
        </Criterion>
      </ul>
    </section>
  );
};
