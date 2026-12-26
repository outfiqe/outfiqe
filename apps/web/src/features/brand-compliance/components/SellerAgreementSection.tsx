"use client";

import { Button, Checkbox, FormBanner, Input, Label } from "@outfiqe/design-system";
import type { BrandComplianceOverview, PendingPolicyDocument } from "@outfiqe/types";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { type FormEvent, useId, useState } from "react";

import { PolicyLinks } from "@/features/policies/components/PolicyLinks";
import { buildPolicyVersionPath } from "@/features/policies/constants/policyDocuments";
import { useAcceptPolicies } from "@/features/policies/hooks/useAcceptPolicies";
import { formatNepalDate } from "@/shared/lib/nepalFormatting";

import {
  BRAND_COMPLIANCE_QUERY_ROOT,
  COMPLIANCE_SECTION_ANCHOR,
} from "../constants/brandCompliance.constants";
import { ComplianceSection } from "./ComplianceSection";

const SIGNATORY_MIN_LENGTH = 2;
const SIGNATORY_MAX_LENGTH = 100;

const AcceptSellerAgreement = ({ pendingDocument }: { pendingDocument: PendingPolicyDocument }) => {
  const nameId = useId();
  const roleId = useId();
  const checkboxId = useId();
  const queryClient = useQueryClient();
  const acceptPolicies = useAcceptPolicies();
  const [signatoryName, setSignatoryName] = useState("");
  const [signatoryRole, setSignatoryRole] = useState("");
  const [hasTicked, setHasTicked] = useState(false);
  const isReady =
    hasTicked &&
    signatoryName.trim().length >= SIGNATORY_MIN_LENGTH &&
    signatoryRole.trim().length >= SIGNATORY_MIN_LENGTH;

  const acceptAgreement = (event: FormEvent) => {
    event.preventDefault();
    if (!isReady) return;
    acceptPolicies.mutate(
      {
        versionIds: [pendingDocument.versionId],
        signatoryName: signatoryName.trim(),
        signatoryRole: signatoryRole.trim(),
        source: "SETTINGS",
      },
      {
        onSuccess: () =>
          void queryClient.invalidateQueries({ queryKey: [BRAND_COMPLIANCE_QUERY_ROOT] }),
      },
    );
  };

  return (
    <form onSubmit={acceptAgreement} className="rounded-xl border border-border bg-muted/40 p-4">
      {acceptPolicies.isError && <FormBanner>{acceptPolicies.error.message}</FormBanner>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={nameId}>Your full name</Label>
          <Input
            id={nameId}
            value={signatoryName}
            maxLength={SIGNATORY_MAX_LENGTH}
            autoComplete="name"
            required
            onChange={(event) => setSignatoryName(event.target.value)}
          />
        </div>
        <div>
          <Label htmlFor={roleId}>Your role in the business</Label>
          <Input
            id={roleId}
            value={signatoryRole}
            maxLength={SIGNATORY_MAX_LENGTH}
            autoComplete="organization-title"
            required
            onChange={(event) => setSignatoryRole(event.target.value)}
          />
        </div>
      </div>
      <div className="mt-4 flex items-start gap-2.5">
        <Checkbox
          id={checkboxId}
          checked={hasTicked}
          required
          onChange={(event) => setHasTicked(event.target.checked)}
          className="mt-0.5"
        />
        <label htmlFor={checkboxId} className="text-sm text-muted-foreground">
          I accept the <PolicyLinks documents={[pendingDocument]} /> for this brand.
        </label>
      </div>
      <Button
        type="submit"
        size="sm"
        className="mt-3"
        disabled={!isReady || acceptPolicies.isPending}
        isLoading={acceptPolicies.isPending}
      >
        Accept for the brand
      </Button>
    </form>
  );
};

export const SellerAgreementSection = ({
  agreement: { pendingDocument, history },
}: {
  agreement: BrandComplianceOverview["agreement"];
}) => (
  <ComplianceSection
    anchorId={COMPLIANCE_SECTION_ANCHOR.SELLER_AGREEMENT}
    title="Seller agreement"
    description="The terms your brand sells under on Outfiqe."
  >
    {pendingDocument ? (
      <AcceptSellerAgreement pendingDocument={pendingDocument} />
    ) : (
      <p className="text-sm text-muted-foreground">
        Nothing to accept right now. Read the{" "}
        <Link href="/legal/brand-terms" className="font-medium text-foreground underline">
          seller terms
        </Link>
        .
      </p>
    )}

    <h3 className="mt-4 text-sm font-medium text-foreground">Acceptance history</h3>
    {history.length === 0 ? (
      <p className="mt-1 text-sm text-muted-foreground">No acceptances yet.</p>
    ) : (
      <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
        {history.map((acceptance) => (
          <li key={acceptance.id}>
            <Link
              href={buildPolicyVersionPath(acceptance.documentType, acceptance.versionNumber)}
              className="font-medium text-foreground underline underline-offset-2"
            >
              {acceptance.title}
            </Link>{" "}
            · version {acceptance.versionNumber} · {acceptance.signatoryName},{" "}
            {acceptance.signatoryRole} · {formatNepalDate(acceptance.acceptedAt)}
          </li>
        ))}
      </ul>
    )}
  </ComplianceSection>
);
