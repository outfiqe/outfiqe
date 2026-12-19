import { Badge, Button, ConfirmModal, FormBanner } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { useState } from "react";

import { ApiClientError } from "@/lib/apiClient";
import { getErrorMessage } from "@/lib/errorMessages";

import { organizationsApi } from "../api/organizationsApi";
import type { OrganizationListItem, OwnerHandoff } from "../api/organizationsSchemas";
import {
  BRAND_HAS_NO_OWNER_ERROR_CODE,
  ORGANIZATIONS_QUERY_KEY,
  OWNER_HANDOFF_ACTION_LABEL,
  OWNER_HANDOFF_BADGE_TONE,
} from "../constants/organizations.constants";
import { toOwnerHandoffBadgeLabel } from "../utils/ownerHandoff.utils";

const BRAND_HAS_NO_OWNER_MESSAGE = "This brand has no owner account yet.";

const toHandoffErrorMessage = (error: unknown): string =>
  error instanceof ApiClientError && error.code === BRAND_HAS_NO_OWNER_ERROR_CODE
    ? BRAND_HAS_NO_OWNER_MESSAGE
    : getErrorMessage(error);

const SendToOwnerConfirm = ({
  organization,
  onClose,
}: {
  organization: OrganizationListItem;
  onClose: () => void;
}) => {
  const { id, name, linkedBrandName } = organization;
  const sendToOwner = useApiMutation({
    mutationFn: () => organizationsApi.sendToBrandOwner(id),
    invalidateKeys: [ORGANIZATIONS_QUERY_KEY],
    successMessage: `Sent ${name} to its brand owner.`,
    onSuccess: () => onClose(),
  });

  return (
    <ConfirmModal
      open
      title={`Send ${name} to its owner?`}
      description={`${linkedBrandName ?? "The brand"}'s owner is emailed a request to take over this workspace. Once they accept, Outfiqe staff are removed from it. Any earlier request is cancelled.`}
      confirmLabel="Send to owner"
      pendingLabel="Sending…"
      isPending={sendToOwner.isPending}
      onConfirm={() => sendToOwner.mutate()}
      onCancel={onClose}
    >
      {sendToOwner.isError && <FormBanner>{toHandoffErrorMessage(sendToOwner.error)}</FormBanner>}
    </ConfirmModal>
  );
};

export const OwnerHandoffRow = ({
  organization,
  ownerHandoff,
  canSend,
}: {
  organization: OrganizationListItem;
  ownerHandoff: OwnerHandoff;
  canSend: boolean;
}) => {
  const [isConfirming, setIsConfirming] = useState(false);
  const { status } = ownerHandoff;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3">
      <Badge tone={OWNER_HANDOFF_BADGE_TONE[status]} showDot={false}>
        {toOwnerHandoffBadgeLabel(ownerHandoff)}
      </Badge>
      {canSend && (
        <Button size="sm" variant="outline" onClick={() => setIsConfirming(true)}>
          {OWNER_HANDOFF_ACTION_LABEL[status]}
        </Button>
      )}
      {isConfirming && (
        <SendToOwnerConfirm organization={organization} onClose={() => setIsConfirming(false)} />
      )}
    </div>
  );
};
