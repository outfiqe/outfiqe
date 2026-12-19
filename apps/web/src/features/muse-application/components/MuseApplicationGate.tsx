"use client";

import { Button, FormBanner } from "@outfiqe/design-system";

import {
  FORM_MODE,
  MUSE_APPLY_ACCESS,
  MUSE_DASHBOARD_PATH,
} from "../constants/museApplication.constants";
import { useMuseEligibility } from "../hooks/useMuseEligibility";
import { formatMuseDate } from "../utils/museApplicationDates";
import { getAllowedMuseMethods, resolveMuseApplyAccess } from "../utils/museApplyAccess";
import { MuseApplicationForm } from "./MuseApplicationForm";
import { MuseApplicationOutcomeCard } from "./MuseApplicationOutcomeCard";
import { MusePathPanel } from "./MusePathPanel";
import { MusePathPanelSkeleton } from "./MusePathPanelSkeleton";

type MuseApplicationGateProps = {
  applicant: { id: string; name: string; email: string };
  rejectionNotice: string | null;
  onApplicationSent: () => void;
};

export const MuseApplicationGate = ({
  applicant,
  rejectionNotice,
  onApplicationSent,
}: MuseApplicationGateProps) => {
  const { data: eligibility, isPending, isError, refetch } = useMuseEligibility();

  if (isPending) return <MusePathPanelSkeleton />;

  if (isError) {
    return (
      <FormBanner>
        We couldn&apos;t check whether you can apply.{" "}
        <Button type="button" variant="link" size="sm" onClick={() => void refetch()}>
          Try again
        </Button>
      </FormBanner>
    );
  }

  const access = resolveMuseApplyAccess(eligibility);
  const isInvited =
    access === MUSE_APPLY_ACCESS.INVITED_ONLY || access === MUSE_APPLY_ACCESS.ELIGIBLE_AND_INVITED;

  if (access === MUSE_APPLY_ACCESS.ALREADY_A_MUSE) {
    return (
      <MuseApplicationOutcomeCard
        title="You're already a muse"
        actionHref={MUSE_DASHBOARD_PATH}
        actionLabel="Go to your muse dashboard"
      >
        <p>You can start dropping your looks now.</p>
      </MuseApplicationOutcomeCard>
    );
  }

  if (access === MUSE_APPLY_ACCESS.CLOSED) {
    return (
      <div className="space-y-6">
        <MusePathPanel eligibility={eligibility} />
        <p className="text-sm text-muted-foreground">
          The application opens as soon as you reach the requirements.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {isInvited && (
        <FormBanner tone="success" className="mb-0">
          <p className="font-medium">You&apos;ve been invited to apply.</p>
          {eligibility.inviteExpiresAt && (
            <p className="mt-1">
              This invitation is open until {formatMuseDate(eligibility.inviteExpiresAt)}.
            </p>
          )}
        </FormBanner>
      )}
      {access === MUSE_APPLY_ACCESS.ELIGIBLE && (
        <FormBanner tone="success" className="mb-0">
          You&apos;ve reached the requirements, so you can apply now.
        </FormBanner>
      )}
      {access === MUSE_APPLY_ACCESS.INVITED_ONLY && <MusePathPanel eligibility={eligibility} />}
      {rejectionNotice && (
        <FormBanner tone="neutral" className="mb-0">
          {rejectionNotice}
        </FormBanner>
      )}
      <MuseApplicationForm
        key={access}
        mode={FORM_MODE.CREATE}
        applicant={applicant}
        allowedMethods={getAllowedMuseMethods(access)}
        onApplicationSent={onApplicationSent}
      />
    </div>
  );
};
