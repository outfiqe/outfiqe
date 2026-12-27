import {
  RecordFilterChips,
  RecordList,
  RecordRow,
  RecordToolbar,
  StatusBadge,
} from "@outfiqe/components";
import { Button, toast } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { formatDate } from "@outfiqe/utils";
import { useState } from "react";

import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { getErrorMessage } from "@/lib/errorMessages";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { bankAccountsAdminApi } from "../api/bankAccountsApi";
import {
  ownerTypeSchema,
  type OwnerTypeValue,
  type RevealedBankAccount,
  VERIFIED_FILTER_VALUES,
  type VerifiedFilterValue,
} from "../api/bankAccountsSchemas";
import { useInfiniteBankAccounts } from "../hooks/useInfiniteBankAccounts";
import { describeQrCheckNote, describeVerificationBadge } from "../utils/bankQrCheck.utils";

const OWNER_TABS: OwnerTypeValue[] = ownerTypeSchema.options;
const OWNER_TAB_LABEL: Record<OwnerTypeValue, string> = {
  CREATOR: "Muse",
  BUSINESS: "Business",
};
const VERIFIED_FILTER_LABEL: Record<VerifiedFilterValue, string> = {
  pending: "Pending",
  verified: "Verified",
};
const OWNER_FILTER_OPTIONS = OWNER_TABS.map((owner) => ({
  value: owner,
  label: OWNER_TAB_LABEL[owner],
}));
const VERIFIED_FILTER_OPTIONS = VERIFIED_FILTER_VALUES.map((filter) => ({
  value: filter,
  label: VERIFIED_FILTER_LABEL[filter],
}));
const BANK_ACCOUNT_NOUN = { singular: "bank account", plural: "bank accounts" };
const EMPTY_MESSAGE: Record<VerifiedFilterValue, string> = {
  pending: "No bank accounts waiting for verification.",
  verified: "No verified bank accounts yet.",
};
const OWNER_TYPE_FILTER = oneOfFilter<OwnerTypeValue>(OWNER_TABS, "CREATOR");
const VERIFIED_TYPE_FILTER = oneOfFilter<VerifiedFilterValue>(VERIFIED_FILTER_VALUES, "pending");

export const BankAccountsListSection = () => {
  const { canUse } = usePlatformPermissions();
  const canManageWithdrawals = canUse(PLATFORM_MANAGE_PERMISSION.WITHDRAWALS);
  const [ownerType, setOwnerType] = useSearchFilter("owner", OWNER_TYPE_FILTER);
  const [verifiedFilter, setVerifiedFilter] = useSearchFilter("verified", VERIFIED_TYPE_FILTER);
  const [revealedById, setRevealedById] = useState<Record<string, RevealedBankAccount>>({});

  const {
    data: accountsQuery,
    isLoading,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteBankAccounts(ownerType, verifiedFilter);
  const accounts = accountsQuery?.pages.flatMap((page) => page.items) ?? [];

  const BANK_ACCOUNTS_QUERY_KEY = ["bank-accounts-admin", ownerType];

  const reveal = useApiMutation({
    mutationFn: (id: string) => bankAccountsAdminApi.reveal(ownerType, id),
    onSuccess: (revealed, id) => setRevealedById((current) => ({ ...current, [id]: revealed })),
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  const verify = useApiMutation({
    successMessage: "Bank account verified.",
    mutationFn: (id: string) => bankAccountsAdminApi.verify(ownerType, id),
    invalidateKeys: [BANK_ACCOUNTS_QUERY_KEY],
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  return (
    <div>
      <RecordToolbar>
        <RecordFilterChips
          label="Account type"
          options={OWNER_FILTER_OPTIONS}
          value={ownerType}
          onChange={setOwnerType}
        />
        <RecordFilterChips
          label="Status"
          options={VERIFIED_FILTER_OPTIONS}
          value={verifiedFilter}
          onChange={setVerifiedFilter}
        />
      </RecordToolbar>

      <RecordList
        label="Bank accounts"
        noun={BANK_ACCOUNT_NOUN}
        records={accounts}
        isLoading={isLoading}
        errorMessage={error ? "Couldn't load bank accounts." : null}
        onRetry={() => void refetch()}
        emptyMessage={EMPTY_MESSAGE[verifiedFilter]}
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
        renderRecord={(account) => {
          const {
            id,
            ownerName,
            bankName,
            accountName,
            accountNumberLast4,
            branchName,
            qrCodeImageUrl,
            isVerified,
            createdAt,
          } = account;
          const revealed = revealedById[id];
          const qrCheckNote = describeQrCheckNote(account);

          return (
            <RecordRow
              title={ownerName}
              details={
                <>
                  <span className="block">
                    {bankName} •••• {revealed?.accountNumber ?? accountNumberLast4} · {accountName}{" "}
                    · {branchName}
                  </span>
                  <span className="block">Added {formatDate(createdAt)}</span>
                  {qrCheckNote && <span className="block">{qrCheckNote}</span>}
                </>
              }
              trailing={
                <StatusBadge
                  label={describeVerificationBadge(account)}
                  tone={isVerified ? "positive" : "neutral"}
                />
              }
              actions={
                canManageWithdrawals && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => reveal.mutate(id)}
                      disabled={reveal.isPending}
                      isLoading={reveal.isPending && reveal.variables === id}
                    >
                      {revealed ? "Refresh" : "Reveal"}
                    </Button>
                    {!isVerified && (
                      <Button
                        size="sm"
                        onClick={() => verify.mutate(id)}
                        disabled={verify.isPending}
                        isLoading={verify.isPending && verify.variables === id}
                      >
                        Verify
                      </Button>
                    )}
                  </>
                )
              }
              footer={
                qrCodeImageUrl && (
                  <a
                    href={qrCodeImageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block"
                  >
                    <img
                      src={qrCodeImageUrl}
                      alt={`${ownerName}'s bank QR code`}
                      className="size-32 rounded-lg border border-border object-cover"
                    />
                  </a>
                )
              }
            />
          );
        }}
      />
    </div>
  );
};
