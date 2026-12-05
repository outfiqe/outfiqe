"use client";

import { Button, Checkbox, FormBanner } from "@outfiqe/design-system";
import Link from "next/link";
import { useId, useState } from "react";

import { useAuth } from "@/features/auth";
import { PolicyLinks } from "@/features/policies/components/PolicyLinks";
import { useAcceptPolicies } from "@/features/policies/hooks/useAcceptPolicies";
import { useAgreementStatus } from "@/features/policies/hooks/useAgreementStatus";

export const PendingAcceptance = () => {
  const checkboxId = useId();
  const { isBrandOwner } = useAuth();
  const { data: status } = useAgreementStatus();
  const acceptPolicies = useAcceptPolicies();
  const [hasTicked, setHasTicked] = useState(false);
  const pendingDocuments = status?.pendingDocuments ?? [];
  const ownDocuments = pendingDocuments.filter(({ audience }) => audience !== "BRAND");
  const hasBrandDocuments = pendingDocuments.some(({ audience }) => audience === "BRAND");

  const acceptPendingDocuments = () =>
    acceptPolicies.mutate({
      versionIds: ownDocuments.map(({ versionId }) => versionId),
      source: "SETTINGS",
    });

  return (
    <>
      {ownDocuments.length > 0 && (
        <div className="mb-4 rounded-xl border border-border bg-card p-4">
          {acceptPolicies.isError && <FormBanner>{acceptPolicies.error.message}</FormBanner>}
          <div className="flex items-start gap-2.5">
            <Checkbox
              id={checkboxId}
              checked={hasTicked}
              onChange={(event) => setHasTicked(event.target.checked)}
              className="mt-0.5"
            />
            <label htmlFor={checkboxId} className="text-sm text-muted-foreground">
              I have read and agree to the <PolicyLinks documents={ownDocuments} />.
            </label>
          </div>
          <Button
            type="button"
            size="sm"
            className="mt-3"
            disabled={!hasTicked || acceptPolicies.isPending}
            isLoading={acceptPolicies.isPending}
            onClick={acceptPendingDocuments}
          >
            Accept
          </Button>
        </div>
      )}
      {hasBrandDocuments && isBrandOwner && (
        <p className="mb-4 text-sm text-muted-foreground">
          Your brand has an agreement to accept on the{" "}
          <Link href="/compliance" className="font-medium text-foreground underline">
            Compliance page
          </Link>
          .
        </p>
      )}
    </>
  );
};
