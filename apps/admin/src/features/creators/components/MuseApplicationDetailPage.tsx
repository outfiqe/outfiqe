import { Button, FormBanner } from "@outfiqe/design-system";
import { useQuery } from "@tanstack/react-query";

import { BackLink } from "@/components/BackLink";
import { CardRowSkeleton } from "@/components/CardRowSkeleton";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { getErrorMessage } from "@/lib/errorMessages";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";

import { creatorsApi, MUSE_APPLICATION_QUERY_KEY } from "../api/creatorsApi";
import { hasDecisionDetails } from "../utils/museApplication.utils";
import { ApplicationAnswers } from "./ApplicationAnswers";
import { ApplicationHistory } from "./ApplicationHistory";
import { ApplicationPhotos } from "./ApplicationPhotos";
import { ConsentRecord } from "./ConsentRecord";
import { DecisionPanel } from "./DecisionPanel";
import { EligibilitySnapshot } from "./EligibilitySnapshot";
import { InternalNotes } from "./InternalNotes";
import { MuseApplicationHeader } from "./MuseApplicationHeader";
import { OutfiqeProfileCard } from "./OutfiqeProfileCard";
import { ReviewActions } from "./ReviewActions";
import { SocialProfileCard } from "./SocialProfileCard";

const DETAIL_SKELETON_ROW_COUNT = 4;

export const MuseApplicationDetailPage = ({ applicationId }: { applicationId: string }) => {
  const { canUse } = usePlatformPermissions();
  const canReview = canUse(PLATFORM_MANAGE_PERMISSION.CREATORS);
  const {
    data: detail,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: [MUSE_APPLICATION_QUERY_KEY, applicationId],
    queryFn: () => creatorsApi.get(applicationId),
  });

  if (isLoading) {
    return (
      <div className="space-y-3" aria-busy>
        {Array.from({ length: DETAIL_SKELETON_ROW_COUNT }, (_unused, rowIndex) => (
          <CardRowSkeleton key={rowIndex} textLineCount={3} />
        ))}
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="space-y-3">
        <BackLink to="/creators">All applications</BackLink>
        <FormBanner>
          <p>{getErrorMessage(error)}</p>
          <Button size="sm" variant="outline" className="mt-2" onClick={() => void refetch()}>
            Try again
          </Button>
        </FormBanner>
      </div>
    );
  }

  const { method, socialProfile } = detail;

  return (
    <div className="space-y-4">
      <BackLink to="/creators">All applications</BackLink>
      <MuseApplicationHeader detail={detail} />
      {canReview && <ReviewActions detail={detail} />}

      <div className="grid gap-4 lg:grid-cols-2">
        <OutfiqeProfileCard applicant={detail.applicant} />
        <EligibilitySnapshot snapshot={detail.eligibilitySnapshot} />
        {socialProfile && <SocialProfileCard socialProfile={socialProfile} />}
        {hasDecisionDetails(detail) && <DecisionPanel detail={detail} />}
        <ApplicationAnswers detail={detail} />
        <ConsentRecord consents={detail.consents} />
      </div>

      {method === "OUTFIT_PHOTOS" && <ApplicationPhotos detail={detail} />}

      <div className="grid gap-4 lg:grid-cols-2">
        <InternalNotes detail={detail} canAddNotes={canReview} />
        <ApplicationHistory detail={detail} />
      </div>
    </div>
  );
};
