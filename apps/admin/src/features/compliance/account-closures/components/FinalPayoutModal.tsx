import { ConfirmModal } from "@outfiqe/design-system";
import type { AdminAccountClosureRequestView } from "@outfiqe/types";

import { formatRupees } from "@/features/crm/utils/format.utils";

type FinalPayoutModalProps = {
  request: AdminAccountClosureRequestView;
  isPending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export const FinalPayoutModal = ({
  request,
  isPending,
  onConfirm,
  onCancel,
}: FinalPayoutModalProps) => (
  <ConfirmModal
    open
    title={`Pay out the balance of ${request.user.name}?`}
    description={`${formatRupees(request.balanceOwed)} goes to the finance queue as one withdrawal, to their verified bank account.${request.status === "PENDING" ? " Close the account once finance has paid it." : ""}`}
    confirmLabel="Pay out balance"
    pendingLabel="Sending…"
    isPending={isPending}
    onConfirm={onConfirm}
    onCancel={onCancel}
  />
);
