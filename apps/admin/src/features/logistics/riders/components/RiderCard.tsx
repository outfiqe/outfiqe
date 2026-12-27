import { RecordRow, StatusBadge } from "@outfiqe/components";
import { Button } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { useState } from "react";

import { getErrorMessage } from "@/lib/errorMessages";

import { ridersApi } from "../api/ridersApi";
import type { Rider, RiderStatus } from "../api/ridersSchemas";
import {
  IDENTITY_DOCUMENT_TYPE_LABELS,
  RIDER_EMPLOYMENT_TYPE_LABELS,
  RIDER_STATUS_DESCRIPTION,
} from "../constants/riderLabels";
import { RIDERS_QUERY_KEY } from "../constants/riderQueryKeys";
import { listRiderStatusActions, needsIdentityCheck } from "../utils/riderActions.utils";
import { IdentityCheckModal } from "./IdentityCheckModal";

type RiderCardProps = {
  rider: Rider;
  canManage: boolean;
};

export const RiderCard = ({ rider, canManage }: RiderCardProps) => {
  const [isIdentityCheckOpen, setIsIdentityCheckOpen] = useState(false);
  const {
    name,
    email,
    phone,
    employmentType,
    status,
    identityDocumentType,
    identityDocumentLast4,
  } = rider;

  const changeStatus = useApiMutation({
    errorMessage: getErrorMessage,
    mutationFn: (nextStatus: RiderStatus) => ridersApi.setStatus(rider.id, nextStatus),
    invalidateKeys: [RIDERS_QUERY_KEY],
    successMessage: "Rider updated.",
  });

  return (
    <>
      <RecordRow
        title={name}
        details={
          <>
            <span className="block">
              {RIDER_EMPLOYMENT_TYPE_LABELS[employmentType]} · {email}
              {phone ? ` · ${phone}` : ""}
            </span>
            <span className="block">
              {identityDocumentType && identityDocumentLast4
                ? `ID checked: ${IDENTITY_DOCUMENT_TYPE_LABELS[identityDocumentType]} ending ${identityDocumentLast4}`
                : "ID not checked yet"}
            </span>
          </>
        }
        trailing={<StatusBadge {...RIDER_STATUS_DESCRIPTION[status]} />}
        actions={
          canManage && (
            <>
              {needsIdentityCheck(rider) && (
                <Button size="sm" onClick={() => setIsIdentityCheckOpen(true)}>
                  Check ID
                </Button>
              )}
              {listRiderStatusActions(rider).map(({ label, nextStatus }) => (
                <Button
                  key={nextStatus}
                  size="sm"
                  variant="outline"
                  disabled={changeStatus.isPending}
                  onClick={() => changeStatus.mutate(nextStatus)}
                >
                  {label}
                </Button>
              ))}
            </>
          )
        }
      />

      {isIdentityCheckOpen && (
        <IdentityCheckModal rider={rider} onClose={() => setIsIdentityCheckOpen(false)} />
      )}
    </>
  );
};
