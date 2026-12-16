"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Button,
  Form,
  FormBanner,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Modal,
  Select,
  Skeleton,
  toast,
} from "@outfiqe/design-system";
import { useForm } from "react-hook-form";

import { PRIVATE_ANALYTICS_CLASS_NAME } from "@/features/analytics/constants/analytics.constants";
import { useNepalBanks } from "@/features/nepal-banks";
import { EmailedCodeModal } from "@/shared/components/EmailedCodeModal";
import { ApiClientError } from "@/shared/lib/apiClient";
import { getErrorMessage } from "@/shared/lib/errorMessages";

import {
  type AddBankAccountInput,
  addBankAccountSchema,
  OwnerType,
  type OwnerTypeValue,
} from "../api/bankAccountSchemas";
import {
  BANK_ACCOUNT_ADDED_TOASTS,
  BANK_DETAILS_CODE_DESCRIPTION,
} from "../constants/bankQrMessages";
import { useAddBankAccount } from "../hooks/useAddBankAccount";
import { useBankDetailsCode } from "../hooks/useBankDetailsCode";
import { isBankDetailsCodeErrorCode } from "../utils/bankDetailsCode";
import { BankQrUploadField } from "./BankQrUploadField";

type AddBankAccountModalProps = {
  ownerType: OwnerTypeValue;
  onClose: () => void;
};

export const AddBankAccountModal = ({ ownerType, onClose }: AddBankAccountModalProps) => {
  const { data: banks, isPending: isBanksPending } = useNepalBanks();
  const addBankAccount = useAddBankAccount(ownerType);
  const bankDetailsCode = useBankDetailsCode();
  const requiresEmailedCode = ownerType === OwnerType.BUSINESS;
  const { isEnteringCode, stopEnteringCode } = bankDetailsCode;
  const addError = addBankAccount.error;
  const isCodeError = isBankDetailsCodeErrorCode(addError?.code);

  const form = useForm<AddBankAccountInput>({
    resolver: zodResolver(addBankAccountSchema),
    defaultValues: {
      bankId: "",
      accountName: "",
      accountNumber: "",
      confirmAccountNumber: "",
      branchName: "",
      qrCodeImageUrl: "",
    },
    mode: "onBlur",
  });

  const submitBankAccount = async (values: AddBankAccountInput, code?: string) => {
    const addedBankAccount = await addBankAccount
      .mutateAsync(code ? { ...values, code } : values)
      .catch((error: unknown) => {
        const isCodeRejected =
          error instanceof ApiClientError && isBankDetailsCodeErrorCode(error.code);
        if (!isCodeRejected) stopEnteringCode();
        return null;
      });
    if (!addedBankAccount) return;

    const { bankAccount, nameMismatch } = addedBankAccount;
    if (bankAccount.isVerified) {
      toast.success(BANK_ACCOUNT_ADDED_TOASTS.VERIFIED);
    } else if (nameMismatch) {
      toast.warning(BANK_ACCOUNT_ADDED_TOASTS.NAME_MISMATCH);
    } else {
      toast.success(BANK_ACCOUNT_ADDED_TOASTS.PENDING);
    }
    onClose();
  };

  const onSubmit = form.handleSubmit(async (values) => {
    if (requiresEmailedCode) {
      bankDetailsCode.requestCode();
      return;
    }
    await submitBankAccount(values);
  });

  const confirmWithCode = form.handleSubmit((values) =>
    submitBankAccount(values, bankDetailsCode.code),
  );

  return (
    <>
      <Modal
        open={!isEnteringCode}
        onClose={onClose}
        title="Add bank account"
        ariaLabel="Add bank account"
      >
        <Form {...form}>
          <form onSubmit={onSubmit} noValidate className={PRIVATE_ANALYTICS_CLASS_NAME}>
            {addBankAccount.isError && !isCodeError && (
              <FormBanner className="mb-4">{getErrorMessage(addBankAccount.error)}</FormBanner>
            )}
            {bankDetailsCode.sendCodeError && (
              <FormBanner className="mb-4">{bankDetailsCode.sendCodeError.message}</FormBanner>
            )}

            <BankQrUploadField form={form} />

            <FormField
              control={form.control}
              name="bankId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Bank</FormLabel>
                  <FormControl>
                    {isBanksPending ? (
                      <Skeleton className="h-11 w-full rounded-lg" />
                    ) : (
                      <Select {...field}>
                        <option value="">Select a bank</option>
                        {banks?.map((bank) => (
                          <option key={bank.id} value={bank.id}>
                            {bank.name} ({bank.code})
                          </option>
                        ))}
                      </Select>
                    )}
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="accountName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Account holder name</FormLabel>
                  <FormControl>
                    <Input autoComplete="off" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="accountNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Account number</FormLabel>
                    <FormControl>
                      <Input inputMode="numeric" autoComplete="off" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="confirmAccountNumber"
                render={({ field }) => (
                  <FormItem className="mt-0">
                    <FormLabel>Confirm account number</FormLabel>
                    <FormControl>
                      <Input inputMode="numeric" autoComplete="off" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="branchName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Branch</FormLabel>
                  <FormControl>
                    <Input autoComplete="off" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="mt-6 flex justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={addBankAccount.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                isLoading={addBankAccount.isPending || bankDetailsCode.isSendingCode}
              >
                Add bank account
              </Button>
            </div>
          </form>
        </Form>
      </Modal>
      <EmailedCodeModal
        open={isEnteringCode}
        title="Confirm new bank account"
        description={BANK_DETAILS_CODE_DESCRIPTION}
        confirmLabel="Add bank account"
        code={bankDetailsCode.code}
        errorMessage={isCodeError ? (addError?.message ?? null) : null}
        isSubmitting={addBankAccount.isPending}
        isResending={bankDetailsCode.isSendingCode}
        resendSecondsLeft={bankDetailsCode.resendSecondsLeft}
        onCodeChange={bankDetailsCode.setCode}
        onSubmit={() => void confirmWithCode()}
        onResend={() => {
          addBankAccount.reset();
          bankDetailsCode.resendCode();
        }}
        onCancel={() => {
          addBankAccount.reset();
          stopEnteringCode();
        }}
      />
    </>
  );
};
