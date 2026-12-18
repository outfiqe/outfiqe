"use client";

import { Skeleton } from "@outfiqe/design-system";
import Link from "next/link";

import { buildPolicyPath } from "@/features/policies/constants/policyDocuments";
import { useCurrentPolicies } from "@/features/policies/hooks/useCurrentPolicies";
import { LoadErrorNotice } from "@/shared/components/LoadErrorNotice";
import { formatNepalDate } from "@/shared/lib/nepalFormatting";

import { PendingAcceptance } from "./PendingAcceptance";
import { PrivacySection } from "./PrivacySection";

export const AgreementDocumentsSection = () => {
  const { data: versions, isPending, isError, refetch } = useCurrentPolicies();

  return (
    <PrivacySection title="Documents" description="The current versions of our policies.">
      <PendingAcceptance />

      {isPending && <Skeleton className="h-24 w-full rounded-xl" />}
      {isError && (
        <LoadErrorNotice message="We couldn't load the documents." onRetry={() => void refetch()} />
      )}
      {versions?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No versioned documents are published yet. You can read our{" "}
          <Link href="/legal/privacy" className="font-medium text-foreground underline">
            privacy policy
          </Link>{" "}
          and{" "}
          <Link href="/legal/terms" className="font-medium text-foreground underline">
            terms
          </Link>
          .
        </p>
      )}
      {versions && versions.length > 0 && (
        <ul className="space-y-1.5 text-sm">
          {versions.map(({ id, documentType, title, versionNumber, effectiveAt }) => (
            <li key={id}>
              <Link
                href={buildPolicyPath(documentType)}
                className="font-medium text-foreground underline underline-offset-2"
              >
                {title}
              </Link>
              <span className="text-muted-foreground">
                {" "}
                · version {versionNumber}
                {effectiveAt && ` · effective ${formatNepalDate(effectiveAt)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </PrivacySection>
  );
};
