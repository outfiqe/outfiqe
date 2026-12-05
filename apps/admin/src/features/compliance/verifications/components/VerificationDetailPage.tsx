import { Badge, Button, Skeleton } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { APPROVAL_NOTE_MAX_LENGTH, APPROVAL_NOTE_MIN_LENGTH, formatDateTime } from "@outfiqe/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useState } from "react";

import { BackLink } from "@/components/BackLink";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { getErrorMessage } from "@/lib/errorMessages";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";

import { LoadError } from "../../components/LoadError";
import { ReasonModal } from "../../components/ReasonModal";
import { EMPTY_VALUE_TEXT } from "../../constants/compliance.constants";
import { verificationsApi } from "../api/verificationsApi";
import { NOT_SUBMITTED_STATUS, type VerificationDetail } from "../api/verificationsSchemas";
import {
  OUTSTANDING_REQUIREMENT_LABELS,
  REVIEW_REASON_MAX_LENGTH,
  SELLING_BLOCKER_LABELS,
  VERIFICATION_STATUS_LABELS,
  VERIFICATION_STATUS_TONES,
  verificationDetailKey,
  VERIFICATIONS_KEY,
} from "../constants/verification.constants";
import { VerificationDetails } from "./VerificationDetails";
import { VerificationDocuments } from "./VerificationDocuments";

const routeApi = getRouteApi("/_authenticated/compliance/brands/$brandId");

type ReviewDialog = "approve" | "reject" | "reopen" | null;

const SellingSummary = ({ detail }: { detail: VerificationDetail }) => {
  const { selling, outstandingRequirements, brand, pendingSellerAgreement } = detail;
  const blockerTexts = selling.blockers.map((blocker) => SELLING_BLOCKER_LABELS[blocker]);

  return (
    <section className="space-y-1.5 text-sm text-foreground">
      <h2 className="font-display text-lg font-bold">Selling</h2>
      <p>
        {selling.canSell
          ? "This brand can sell."
          : `This brand can't sell. ${blockerTexts.join(". ")}.`}
      </p>
      <p className="text-muted-foreground">
        Selling requirements are {selling.isEnforced ? "on" : "off"}.
      </p>
      {brand.suspensionReason && (
        <p className="text-muted-foreground">Suspension reason: {brand.suspensionReason}</p>
      )}
      {pendingSellerAgreement && (
        <p className="text-muted-foreground">
          Waiting for acceptance of {pendingSellerAgreement.title}, version{" "}
          {pendingSellerAgreement.versionNumber}.
        </p>
      )}
      {outstandingRequirements.length > 0 && (
        <ul className="list-disc pl-5">
          {outstandingRequirements.map((requirement) => (
            <li key={requirement}>{OUTSTANDING_REQUIREMENT_LABELS[requirement]}</li>
          ))}
        </ul>
      )}
    </section>
  );
};

export const VerificationDetailPage = () => {
  const { brandId } = routeApi.useParams();
  const { canUse } = usePlatformPermissions();
  const canManage = canUse(PLATFORM_MANAGE_PERMISSION.COMPLIANCE);
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<ReviewDialog>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: verificationDetailKey(brandId),
    queryFn: () => verificationsApi.getDetail(brandId),
  });

  const reviewOptions = {
    invalidateKeys: [[...verificationDetailKey(brandId)], [...VERIFICATIONS_KEY]],
    onSuccess: () => setDialog(null),
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: verificationDetailKey(brandId) });
    },
  };
  const approve = useApiMutation({
    ...reviewOptions,
    successMessage: "Verification approved.",
    mutationFn: ({ submittedAt, note }: { submittedAt: string; note: string }) =>
      verificationsApi.approve(brandId, submittedAt, note),
  });
  const reject = useApiMutation({
    ...reviewOptions,
    successMessage: "Verification rejected.",
    mutationFn: ({ submittedAt, reason }: { submittedAt: string; reason: string }) =>
      verificationsApi.reject(brandId, submittedAt, reason),
  });
  const reopen = useApiMutation({
    ...reviewOptions,
    successMessage: "Verification reopened.",
    mutationFn: (reason: string) => verificationsApi.reopen(brandId, reason || undefined),
  });

  const switchDialog = (nextDialog: ReviewDialog) => {
    approve.reset();
    reject.reset();
    reopen.reset();
    setDialog(nextDialog);
  };
  const closeDialog = () => switchDialog(null);

  const backLink = <BackLink to="/compliance">All brands</BackLink>;

  if (isLoading) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (!data) {
    return (
      <div>
        {backLink}
        {isError && (
          <LoadError message="Couldn't load this brand." onRetry={() => void refetch()} />
        )}
      </div>
    );
  }

  const { brand, verification, documents } = data;
  const status = verification?.status ?? NOT_SUBMITTED_STATUS;
  const actionError = approve.error ?? reject.error ?? reopen.error;
  const actionErrorMessage = actionError ? getErrorMessage(actionError) : null;

  return (
    <div className="space-y-6">
      {backLink}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-2xl font-bold text-foreground">{brand.name}</h1>
        <Badge tone={VERIFICATION_STATUS_TONES[status]} showDot={false}>
          {VERIFICATION_STATUS_LABELS[status]}
        </Badge>
      </div>

      {canManage && verification && (
        <div className="flex flex-wrap gap-2">
          {verification.status === "SUBMITTED" && (
            <>
              <Button onClick={() => switchDialog("approve")}>Approve</Button>
              <Button variant="outline" onClick={() => switchDialog("reject")}>
                Reject
              </Button>
            </>
          )}
          {verification.status === "VERIFIED" && (
            <Button variant="outline" onClick={() => switchDialog("reopen")}>
              Reopen
            </Button>
          )}
        </div>
      )}

      {verification?.rejectionReason && (
        <p className="text-sm text-foreground">Rejection reason: {verification.rejectionReason}</p>
      )}

      {verification?.status === "VERIFIED" && (
        <section className="space-y-1 text-sm text-foreground">
          <h2 className="font-display text-lg font-bold">Approval</h2>
          <p>
            Approved by {verification.reviewedByName ?? EMPTY_VALUE_TEXT} on{" "}
            {formatDateTime(verification.reviewedAt)}
          </p>
          <p className="whitespace-pre-wrap break-words">
            How the documents were checked: {verification.approvalNote ?? EMPTY_VALUE_TEXT}
          </p>
        </section>
      )}

      {verification ? (
        <VerificationDetails verification={verification} />
      ) : (
        <p className="text-sm text-muted-foreground">
          This brand has not submitted business details.
        </p>
      )}

      <VerificationDocuments brandId={brandId} documents={documents} />
      <SellingSummary detail={data} />

      {dialog === "approve" && verification && (
        <ReasonModal
          title={`Approve ${brand.name}?`}
          description="The brand owner is emailed. Verified business details are shown to shoppers."
          label="How the documents were checked"
          helpText="Say what you checked them against and where the copy is saved. Only the platform team sees this."
          minLength={APPROVAL_NOTE_MIN_LENGTH}
          maxLength={APPROVAL_NOTE_MAX_LENGTH}
          confirmLabel="Approve verification"
          isReasonRequired
          isPending={approve.isPending}
          errorMessage={actionErrorMessage}
          onConfirm={(note) => approve.mutate({ submittedAt: verification.submittedAt, note })}
          onCancel={closeDialog}
        />
      )}
      {dialog === "reject" && verification && (
        <ReasonModal
          title={`Reject ${brand.name}?`}
          description="The brand owner is emailed this reason."
          label="Reason"
          maxLength={REVIEW_REASON_MAX_LENGTH}
          confirmLabel="Reject verification"
          isReasonRequired
          isPending={reject.isPending}
          errorMessage={actionErrorMessage}
          onConfirm={(reason) => reject.mutate({ submittedAt: verification.submittedAt, reason })}
          onCancel={closeDialog}
        />
      )}
      {dialog === "reopen" && (
        <ReasonModal
          title={`Reopen ${brand.name}?`}
          description="The verification goes back to awaiting review. While selling requirements are on, the brand is on hold until it is approved again."
          label="Reason (optional)"
          maxLength={REVIEW_REASON_MAX_LENGTH}
          confirmLabel="Reopen verification"
          isReasonRequired={false}
          isPending={reopen.isPending}
          errorMessage={actionErrorMessage}
          onConfirm={(reason) => reopen.mutate(reason)}
          onCancel={closeDialog}
        />
      )}
    </div>
  );
};
