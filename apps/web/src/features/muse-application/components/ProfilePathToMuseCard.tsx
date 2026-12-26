"use client";

import { Button, ProgressBar, Skeleton } from "@outfiqe/design-system";
import Link from "next/link";
import type { ReactNode } from "react";

import { useAuth } from "@/features/auth/context/AuthContext";

import type { MuseApplication, MuseEligibility } from "../api/museApplicationSchemas";
import {
  MUSE_APPLICATION_STATUS,
  MUSE_APPLY_ACCESS,
  MUSE_APPLY_BLOCK_REASON,
  MUSE_APPLY_PATH,
  NUMBER_LOCALE,
} from "../constants/museApplication.constants";
import { useMuseEligibility } from "../hooks/useMuseEligibility";
import { useMyMuseApplication } from "../hooks/useMyMuseApplication";
import { formatMuseDate } from "../utils/museApplicationDates";
import { canApplyWithAccess, resolveMuseApplyAccess } from "../utils/museApplyAccess";
import { MuseApplyAction } from "./MuseApplyAction";

const ACTIVE_STATUSES: readonly string[] = [
  MUSE_APPLICATION_STATUS.PENDING_REVIEW,
  MUSE_APPLICATION_STATUS.UNDER_REVIEW,
  MUSE_APPLICATION_STATUS.MORE_INFO_REQUIRED,
];

const formatCount = (count: number): string => count.toLocaleString(NUMBER_LOCALE);

const CardShell = ({ children }: { children: ReactNode }) => (
  <section
    aria-labelledby="profile-path-to-muse-heading"
    className="rounded-2xl border border-border bg-card p-6"
  >
    <h2
      id="profile-path-to-muse-heading"
      className="font-display text-xl font-bold text-foreground"
    >
      Path to muse
    </h2>
    <div className="mt-2 space-y-4">{children}</div>
  </section>
);

const FullPageLink = ({ label }: { label: string }) => (
  <Button asChild variant="outline">
    <Link href={MUSE_APPLY_PATH}>{label}</Link>
  </Button>
);

const CompactProgress = ({
  label,
  current,
  required,
}: {
  label: string;
  current: number;
  required: number;
}) => (
  <div className="space-y-1">
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-foreground">{label}</span>
      <span className="shrink-0 text-muted-foreground">
        {formatCount(current)} of {formatCount(required)}
      </span>
    </div>
    <ProgressBar label={label} value={Math.min(current, required)} max={required} />
  </div>
);

const RequirementsProgress = ({ criteria }: { criteria: MuseEligibility["criteria"] }) => {
  const { followers, qualifiedViews, accountAge, activeWeeks } = criteria;
  return (
    <div className="space-y-3">
      <CompactProgress
        label="Followers (or qualified views)"
        current={followers.current}
        required={followers.required}
      />
      <CompactProgress
        label={`Qualified views in ${qualifiedViews.windowDays} days`}
        current={qualifiedViews.current}
        required={qualifiedViews.required}
      />
      <CompactProgress
        label="Days since you joined"
        current={accountAge.currentDays}
        required={accountAge.requiredDays}
      />
      <CompactProgress
        label="Weeks with a post"
        current={activeWeeks.current}
        required={activeWeeks.required}
      />
    </div>
  );
};

const ApplicationStatus = ({ application }: { application: MuseApplication }) => {
  const needsMoreInfo = application.status === MUSE_APPLICATION_STATUS.MORE_INFO_REQUIRED;
  return (
    <>
      <p className="text-sm text-muted-foreground">
        {needsMoreInfo
          ? "Our team needs a little more from you before they can decide."
          : `We're reviewing your application, sent on ${formatMuseDate(application.submittedAt)}.`}
      </p>
      <FullPageLink label={needsMoreInfo ? "Respond to the team" : "View application"} />
    </>
  );
};

const EligibilityContent = ({
  eligibility,
  rejectionNotice,
}: {
  eligibility: MuseEligibility;
  rejectionNotice: string | null;
}) => {
  const access = resolveMuseApplyAccess(eligibility);

  if (canApplyWithAccess(access)) {
    return (
      <>
        <p className="text-sm text-muted-foreground">
          {access === MUSE_APPLY_ACCESS.INVITED_ONLY
            ? "You've been invited to apply to become a muse."
            : "You've reached the requirements, so you can apply now."}
        </p>
        {rejectionNotice && <p className="text-sm text-muted-foreground">{rejectionNotice}</p>}
        <MuseApplyAction />
      </>
    );
  }

  return (
    <>
      <p className="text-sm text-muted-foreground">
        Anyone can post on Outfiqe. Applying to become a muse opens once you reach these
        requirements.
      </p>
      <RequirementsProgress criteria={eligibility.criteria} />
      <FullPageLink label="See all requirements" />
    </>
  );
};

const usePathToMuseBody = (): ReactNode => {
  const application = useMyMuseApplication();
  const eligibility = useMuseEligibility();

  if (application.isPending) {
    return (
      <div role="status" aria-label="Loading your path to muse" className="space-y-3">
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  if (application.isError) return <FullPageLink label="Open your muse application" />;

  const { application: latestApplication, cannotApplyReason } = application.data;
  if (cannotApplyReason === MUSE_APPLY_BLOCK_REASON.STAFF_OR_BRAND_ACCOUNT) return null;
  if (cannotApplyReason === MUSE_APPLY_BLOCK_REASON.ALREADY_A_MUSE) return null;

  if (latestApplication && ACTIVE_STATUSES.includes(latestApplication.status)) {
    return <ApplicationStatus application={latestApplication} />;
  }

  if (
    cannotApplyReason === MUSE_APPLY_BLOCK_REASON.REAPPLY_COOLDOWN &&
    latestApplication?.reapplyAllowedAt
  ) {
    return (
      <>
        <p className="text-sm text-muted-foreground">
          Your last application wasn&apos;t approved this time. You can apply again from{" "}
          {formatMuseDate(latestApplication.reapplyAllowedAt)}.
        </p>
        <FullPageLink label="View details" />
      </>
    );
  }

  if (eligibility.isPending) {
    return (
      <div role="status" aria-label="Loading your path to muse" className="space-y-3">
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  if (eligibility.isError) return <FullPageLink label="Open your muse application" />;

  if (resolveMuseApplyAccess(eligibility.data) === MUSE_APPLY_ACCESS.ALREADY_A_MUSE) return null;

  const rejectionNotice =
    latestApplication?.status === MUSE_APPLICATION_STATUS.REJECTED
      ? "Your last application wasn't approved. You're welcome to apply again."
      : null;

  return <EligibilityContent eligibility={eligibility.data} rejectionNotice={rejectionNotice} />;
};

const ProfilePathToMuseSection = () => {
  const body = usePathToMuseBody();
  return body === null ? null : <CardShell>{body}</CardShell>;
};

export const ProfilePathToMuseCard = () => {
  const { isShopper, isCreator } = useAuth();
  if (!isShopper || isCreator) return null;

  return <ProfilePathToMuseSection />;
};
