"use client";

import { Button, Checkbox, FormBanner, Modal } from "@outfiqe/design-system";
import type { PendingPolicyDocument } from "@outfiqe/types";
import { useId, useState } from "react";

import { useAcceptPolicies } from "../hooks/useAcceptPolicies";
import { PolicyLinks } from "./PolicyLinks";

type CommunityGuidelinesGateProps = {
  documents: PendingPolicyDocument[];
  onAccepted: () => void;
  onCancel: () => void;
};

export const CommunityGuidelinesGate = ({
  documents,
  onAccepted,
  onCancel,
}: CommunityGuidelinesGateProps) => {
  const checkboxId = useId();
  const acceptPolicies = useAcceptPolicies();
  const [hasTicked, setHasTicked] = useState(false);

  const acceptGuidelines = async () => {
    try {
      await acceptPolicies.mutateAsync({
        versionIds: documents.map(({ versionId }) => versionId),
      });
      onAccepted();
    } catch {
      setHasTicked(false);
    }
  };

  return (
    <Modal
      open
      onClose={onCancel}
      title="Before you post"
      description="Outfiqe is a place for fashion. Please read and accept our community guidelines to share your first look."
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            Not now
          </Button>
          <Button
            type="button"
            disabled={!hasTicked || acceptPolicies.isPending}
            isLoading={acceptPolicies.isPending}
            onClick={() => void acceptGuidelines()}
          >
            Accept and continue
          </Button>
        </div>
      }
    >
      {acceptPolicies.isError && (
        <FormBanner>We couldn&apos;t save your acceptance. Please try again.</FormBanner>
      )}

      <div className="flex items-start gap-2.5">
        <Checkbox
          id={checkboxId}
          checked={hasTicked}
          onChange={(event) => setHasTicked(event.target.checked)}
          className="mt-0.5"
        />
        <label htmlFor={checkboxId} className="text-sm text-muted-foreground">
          I have read and agree to the <PolicyLinks documents={documents} />.
        </label>
      </div>
    </Modal>
  );
};
