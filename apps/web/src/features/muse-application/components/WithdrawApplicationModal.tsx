"use client";

import { ConfirmModal, FormBanner } from "@outfiqe/design-system";
import { useState } from "react";

import { useWithdrawMuseApplication } from "../hooks/useWithdrawMuseApplication";
import { getMuseApplicationErrorMessage } from "../utils/museApplicationErrors";

type WithdrawApplicationModalProps = {
  open: boolean;
  onClose: () => void;
};

export const WithdrawApplicationModal = ({ open, onClose }: WithdrawApplicationModalProps) => {
  const withdrawApplication = useWithdrawMuseApplication();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const withdraw = async () => {
    setErrorMessage(null);
    try {
      await withdrawApplication.mutateAsync();
      onClose();
    } catch (withdrawError) {
      setErrorMessage(getMuseApplicationErrorMessage(withdrawError));
    }
  };

  return (
    <ConfirmModal
      open={open}
      title="Withdraw your application?"
      description="Our team will stop reviewing it. You can apply again whenever you like."
      confirmLabel="Withdraw application"
      pendingLabel="Withdrawing…"
      cancelLabel="Keep my application"
      destructive
      isPending={withdrawApplication.isPending}
      onConfirm={() => void withdraw()}
      onCancel={onClose}
    >
      {errorMessage && <FormBanner>{errorMessage}</FormBanner>}
    </ConfirmModal>
  );
};
