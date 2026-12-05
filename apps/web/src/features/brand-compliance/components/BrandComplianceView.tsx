"use client";

import { Skeleton } from "@outfiqe/design-system";

import { LoadErrorNotice } from "@/shared/components/LoadErrorNotice";

import { useBrandComplianceOverview } from "../hooks/useBrandCompliance";
import { FeesAndSettlementSection } from "./FeesAndSettlementSection";
import { SellerAgreementSection } from "./SellerAgreementSection";
import { SellingStatusSection } from "./SellingStatusSection";
import { VerificationDocumentsSection } from "./VerificationDocumentsSection";
import { VerificationForm } from "./VerificationForm";

export const BrandComplianceView = () => {
  const { data: overview, isError, refetch } = useBrandComplianceOverview();

  if (isError && !overview) {
    return (
      <LoadErrorNotice
        message="We couldn't load your compliance details."
        onRetry={() => void refetch()}
      />
    );
  }

  if (!overview) {
    return (
      <div role="status" aria-label="Loading" className="mt-6 space-y-4">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  const { account, verification, documents, agreement, commission, settlement } = overview;
  const isSuspended = account.status !== "ACTIVE";

  return (
    <>
      <SellingStatusSection overview={overview} />
      <VerificationForm
        key={verification?.status ?? "NOT_SENT"}
        verification={verification}
        isReadOnly={isSuspended}
      />
      <VerificationDocumentsSection
        documents={documents}
        hasSavedVerification={verification !== null}
        canChange={!isSuspended && verification?.status !== "VERIFIED"}
      />
      <SellerAgreementSection agreement={agreement} />
      <FeesAndSettlementSection commission={commission} settlement={settlement} />
    </>
  );
};
