"use client";

import { Button, Skeleton } from "@outfiqe/design-system";
import Link from "next/link";

import { buildPolicyVersionPath } from "@/features/policies/constants/policyDocuments";
import { LoadErrorNotice } from "@/shared/components/LoadErrorNotice";
import { formatNepalDate } from "@/shared/lib/nepalFormatting";

import { useOwnAcceptances } from "../hooks/useOwnAcceptances";
import { PrivacySection } from "./PrivacySection";

export const AcceptanceHistorySection = () => {
  const { data, isPending, isError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useOwnAcceptances();
  const acceptances = data?.pages.flatMap((page) => page.acceptances) ?? [];

  return (
    <PrivacySection title="What you have accepted">
      {isPending && <Skeleton className="h-20 w-full rounded-xl" />}
      {isError && (
        <LoadErrorNotice
          message="We couldn't load your acceptance history."
          onRetry={() => void refetch()}
        />
      )}
      {data && acceptances.length === 0 && (
        <p className="text-sm text-muted-foreground">You haven&apos;t accepted any versions yet.</p>
      )}
      {acceptances.length > 0 && (
        <ul className="space-y-1.5 text-sm">
          {acceptances.map(({ id, documentType, versionNumber, title, acceptedAt }) => (
            <li key={id}>
              <Link
                href={buildPolicyVersionPath(documentType, versionNumber)}
                className="font-medium text-foreground underline underline-offset-2"
              >
                {title}
              </Link>
              <span className="text-muted-foreground">
                {" "}
                · version {versionNumber} · accepted {formatNepalDate(acceptedAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {hasNextPage && (
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={() => void fetchNextPage()}
          isLoading={isFetchingNextPage}
        >
          Load more
        </Button>
      )}
    </PrivacySection>
  );
};
