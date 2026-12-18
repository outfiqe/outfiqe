"use client";

import { Badge, Button, toast } from "@outfiqe/design-system";
import { Landmark } from "lucide-react";

import { PRIVATE_ANALYTICS_CLASS_NAME } from "@/features/analytics/constants/analytics.constants";
import { EmailedCodeModal } from "@/shared/components/EmailedCodeModal";
import { ApiClientError } from "@/shared/lib/apiClient";
import { getErrorMessage } from "@/shared/lib/errorMessages";

import { type BankAccount, OwnerType, type OwnerTypeValue } from "../api/bankAccountSchemas";
import { BANK_DETAILS_CODE_DESCRIPTION } from "../constants/bankQrMessages";
import { useBankDetailsCode } from "../hooks/useBankDetailsCode";
import { useSetDefaultBankAccount } from "../hooks/useSetDefaultBankAccount";
import { isBankDetailsCodeErrorCode } from "../utils/bankDetailsCode";

type BankAccountCardProps = {
  ownerType: OwnerTypeValue;
  bankAccount: BankAccount;
};

export const BankAccountCard = ({ ownerType, bankAccount }: BankAccountCardProps) => {
  const setDefault = useSetDefaultBankAccount(ownerType);
  const bankDetailsCode = useBankDetailsCode();
  const requiresEmailedCode = ownerType === OwnerType.BUSINESS;
  const { isEnteringCode, stopEnteringCode } = bankDetailsCode;
  const isCodeError = isBankDetailsCodeErrorCode(setDefault.error?.code);
  const {
    id,
    bankName,
    accountName,
    accountNumberLast4,
    branchName,
    qrCodeImageUrl,
    isDefault,
    isVerified,
  } = bankAccount;

  const makeDefault = async (code?: string) => {
    try {
      await setDefault.mutateAsync({ id, code });
      stopEnteringCode();
    } catch (error) {
      const isCodeRejected =
        error instanceof ApiClientError && isBankDetailsCodeErrorCode(error.code);
      if (isCodeRejected) return;
      stopEnteringCode();
      toast.error(getErrorMessage(error));
    }
  };

  const requestMakeDefault = () => {
    if (requiresEmailedCode) {
      bankDetailsCode.requestCode();
      return;
    }
    void makeDefault();
  };

  return (
    <>
      <div
        className={`${PRIVATE_ANALYTICS_CLASS_NAME} flex items-center gap-4 rounded-2xl border border-border p-4`}
      >
        {qrCodeImageUrl ? (
          <a
            href={qrCodeImageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="size-11 shrink-0 overflow-hidden rounded-lg border border-border bg-cover bg-center"
            style={{ backgroundImage: `url(${qrCodeImageUrl})` }}
            aria-label="View bank QR code"
          />
        ) : (
          <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted">
            <Landmark className="size-5 text-foreground/60" strokeWidth={1.5} />
          </div>
        )}

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">
            {bankName} •••• {accountNumberLast4}
          </p>
          <p className="mt-1 truncate text-xs text-muted-foreground">
            {accountName} · {branchName}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {isDefault && (
            <Badge tone="positive" showDot={false}>
              Default
            </Badge>
          )}
          {isVerified ? (
            <Badge tone="success" showDot={false}>
              Verified
            </Badge>
          ) : (
            <Badge tone="neutral" showDot={false}>
              Pending verification
            </Badge>
          )}
          {!isDefault && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={requestMakeDefault}
              disabled={setDefault.isPending || bankDetailsCode.isSendingCode}
            >
              Set as default
            </Button>
          )}
        </div>
      </div>
      <EmailedCodeModal
        open={isEnteringCode}
        title="Make this the default account"
        description={BANK_DETAILS_CODE_DESCRIPTION}
        confirmLabel="Set as default"
        code={bankDetailsCode.code}
        errorMessage={isCodeError ? (setDefault.error?.message ?? null) : null}
        isSubmitting={setDefault.isPending}
        isResending={bankDetailsCode.isSendingCode}
        resendSecondsLeft={bankDetailsCode.resendSecondsLeft}
        onCodeChange={bankDetailsCode.setCode}
        onSubmit={() => void makeDefault(bankDetailsCode.code)}
        onResend={() => {
          setDefault.reset();
          bankDetailsCode.resendCode();
        }}
        onCancel={() => {
          setDefault.reset();
          stopEnteringCode();
        }}
      />
    </>
  );
};
