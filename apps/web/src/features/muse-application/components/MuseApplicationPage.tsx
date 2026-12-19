"use client";

import { Button, FormBanner } from "@outfiqe/design-system";
import { useState } from "react";

import type { MuseApplication } from "../api/museApplicationSchemas";
import {
  FORM_MODE,
  MUSE_APPLICATION_STATUS,
  MUSE_APPLICATION_VIEW,
  MUSE_DASHBOARD_PATH,
} from "../constants/museApplication.constants";
import { useMyMuseApplication } from "../hooks/useMyMuseApplication";
import { formatMuseDate } from "../utils/museApplicationDates";
import { resolveMuseApplicationView } from "../utils/museApplicationView";
import { MuseApplicationForm } from "./MuseApplicationForm";
import { MuseApplicationGate } from "./MuseApplicationGate";
import { MuseApplicationOutcomeCard } from "./MuseApplicationOutcomeCard";
import { MuseApplicationSkeleton } from "./MuseApplicationSkeleton";
import { MuseApplicationStatusCard } from "./MuseApplicationStatusCard";

type MuseApplicationPageProps = {
  applicant: { id: string; name: string; email: string };
};

const buildRejectionNotice = (application: MuseApplication | null): string | null =>
  application?.status === MUSE_APPLICATION_STATUS.REJECTED
    ? `Your last application wasn't approved.${application.decisionReason ? ` ${application.decisionReason}` : ""} You're welcome to apply again.`
    : null;

export const MuseApplicationPage = ({ applicant }: MuseApplicationPageProps) => {
  const { data: applicationState, isPending, isError, refetch } = useMyMuseApplication();
  const [hasJustSentApplication, setHasJustSentApplication] = useState(false);

  if (isPending) return <MuseApplicationSkeleton />;

  if (isError) {
    return (
      <FormBanner>
        We couldn&apos;t load your application.{" "}
        <Button type="button" variant="link" size="sm" onClick={() => void refetch()}>
          Try again
        </Button>
      </FormBanner>
    );
  }

  const { application } = applicationState;
  const view = resolveMuseApplicationView(applicationState);

  switch (view) {
    case MUSE_APPLICATION_VIEW.EDIT_FORM:
      return (
        <div className="space-y-6">
          <FormBanner tone="neutral" className="mb-0">
            <p className="font-medium">Our team needs a little more from you.</p>
            <p className="mt-1 whitespace-pre-line">{application?.moreInfoRequest}</p>
          </FormBanner>
          <MuseApplicationForm
            key={application?.id}
            mode={FORM_MODE.EDIT}
            applicant={applicant}
            application={application ?? undefined}
            allowedMethods={application ? [application.method] : []}
            onApplicationSent={() => setHasJustSentApplication(true)}
          />
        </div>
      );

    case MUSE_APPLICATION_VIEW.IN_REVIEW:
      return application ? (
        <MuseApplicationStatusCard
          application={application}
          hasJustSentApplication={hasJustSentApplication}
        />
      ) : null;

    case MUSE_APPLICATION_VIEW.APPROVED:
      return (
        <MuseApplicationOutcomeCard
          title="You're a muse"
          actionHref={MUSE_DASHBOARD_PATH}
          actionLabel="Go to your muse dashboard"
        >
          <p>Welcome to Outfiqe. You can start dropping your looks now.</p>
        </MuseApplicationOutcomeCard>
      );

    case MUSE_APPLICATION_VIEW.REJECTED_COOLDOWN:
      return (
        <MuseApplicationOutcomeCard title="Your application wasn't approved this time">
          {application?.decisionReason && <p>{application.decisionReason}</p>}
          {application?.reapplyAllowedAt && (
            <p>You can apply again from {formatMuseDate(application.reapplyAllowedAt)}.</p>
          )}
        </MuseApplicationOutcomeCard>
      );

    case MUSE_APPLICATION_VIEW.STAFF_OR_BRAND:
      return (
        <MuseApplicationOutcomeCard title="This isn't for your account">
          <p>
            Muse applications are for shopper accounts. Team and brand accounts can&apos;t apply.
          </p>
        </MuseApplicationOutcomeCard>
      );

    case MUSE_APPLICATION_VIEW.UNAVAILABLE:
      return (
        <MuseApplicationOutcomeCard title="You can't apply right now">
          <p>Please check back later.</p>
        </MuseApplicationOutcomeCard>
      );

    case MUSE_APPLICATION_VIEW.FORM:
      return (
        <MuseApplicationGate
          key={application?.id ?? "new"}
          applicant={applicant}
          rejectionNotice={buildRejectionNotice(application)}
          onApplicationSent={() => setHasJustSentApplication(true)}
        />
      );

    default:
      return null;
  }
};
