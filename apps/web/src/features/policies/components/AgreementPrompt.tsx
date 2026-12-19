"use client";

import { Button, Checkbox, FormBanner, Modal } from "@outfiqe/design-system";
import type { PendingPolicyDocument } from "@outfiqe/types";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";

import { useAuth } from "@/features/auth/context/AuthContext";
import { setAgreementRequiredHandler } from "@/shared/lib/apiClient";

import { useAcceptPolicies } from "../hooks/useAcceptPolicies";
import { useAgreementStatus } from "../hooks/useAgreementStatus";
import { mergePendingDocuments } from "../utils/mergePendingDocuments";
import { PolicyLinks } from "./PolicyLinks";

const COMPLIANCE_PATH = "/compliance";
const PATHS_WITHOUT_PROMPT = ["/legal", "/auth"];

export const AgreementPrompt = () => {
  const pathname = usePathname();
  const checkboxId = useId();
  const { isAuthenticated, isBrandOwner, state } = useAuth();
  const { data: status } = useAgreementStatus();
  const acceptPolicies = useAcceptPolicies();
  const [gatedDocuments, setGatedDocuments] = useState<PendingPolicyDocument[]>([]);
  const [isDismissed, setIsDismissed] = useState(false);
  const [hasTicked, setHasTicked] = useState(false);

  useEffect(() => {
    setAgreementRequiredHandler(({ pendingDocuments }) => {
      setGatedDocuments(pendingDocuments);
      setIsDismissed(false);
    });
    return () => setAgreementRequiredHandler(null);
  }, []);

  const pendingDocuments = mergePendingDocuments(status?.pendingDocuments ?? [], gatedDocuments);
  const ownDocuments = pendingDocuments.filter(({ audience }) => audience !== "BRAND");
  const brandDocuments = pendingDocuments.filter(({ audience }) => audience === "BRAND");
  const isOnComplianceBrandStep = pathname === COMPLIANCE_PATH && ownDocuments.length === 0;
  const isOpen =
    isAuthenticated &&
    state.user?.accountSetupRequired !== true &&
    !isDismissed &&
    pendingDocuments.length > 0 &&
    !isOnComplianceBrandStep &&
    !PATHS_WITHOUT_PROMPT.some((path) => pathname.startsWith(path));

  if (!isOpen) return null;

  const dismissPrompt = () => setIsDismissed(true);

  const acceptOwnDocuments = async () => {
    try {
      await acceptPolicies.mutateAsync({
        versionIds: ownDocuments.map(({ versionId }) => versionId),
      });
      setGatedDocuments((documents) => documents.filter(({ audience }) => audience === "BRAND"));
      setHasTicked(false);
    } catch {
      setHasTicked(false);
    }
  };

  return (
    <Modal
      open
      onClose={dismissPrompt}
      title="Please review our agreements"
      description="You can keep browsing, but some actions need your acceptance first."
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={dismissPrompt}>
            Not now
          </Button>
          {ownDocuments.length > 0 && (
            <Button
              type="button"
              disabled={!hasTicked || acceptPolicies.isPending}
              isLoading={acceptPolicies.isPending}
              onClick={() => void acceptOwnDocuments()}
            >
              Accept
            </Button>
          )}
        </div>
      }
    >
      {acceptPolicies.isError && <FormBanner>{acceptPolicies.error.message}</FormBanner>}

      {ownDocuments.length > 0 && (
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
      )}

      {brandDocuments.length > 0 && (
        <p className="mt-4 text-sm text-muted-foreground">
          Your brand also needs to accept the <PolicyLinks documents={brandDocuments} />.{" "}
          {isBrandOwner ? (
            <Link
              href={COMPLIANCE_PATH}
              onClick={dismissPrompt}
              className="font-medium text-foreground underline underline-offset-2"
            >
              Accept it on the Compliance page
            </Link>
          ) : (
            "The brand owner can accept it."
          )}
        </p>
      )}
    </Modal>
  );
};
