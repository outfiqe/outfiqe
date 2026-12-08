import { RadioGroup } from "@outfiqe/design-system";
import type { ClosurePayoutAccountView } from "@outfiqe/types";
import Link from "next/link";

const WALLET_PATH = "/wallet";
const NO_ACCOUNTS = 0;

type ClosurePayoutChoiceProps = {
  accounts: ClosurePayoutAccountView[];
  selectedAccountId: string | null;
  onSelect: (accountId: string) => void;
};

export const ClosurePayoutChoice = ({
  accounts,
  selectedAccountId,
  onSelect,
}: ClosurePayoutChoiceProps) => (
  <div className="mt-3 rounded-xl border border-border bg-card p-4 text-sm">
    <p className="font-medium text-foreground">
      You have earnings that haven&apos;t been paid out.
    </p>
    <p className="mt-1 text-muted-foreground">
      Nothing is forfeited. Once your account has been closed for good, we pay what you are owed to
      the bank account below, even if it is under the usual minimum.
    </p>
    {accounts.length === NO_ACCOUNTS ? (
      <p className="mt-3 text-foreground">
        Add a verified bank account in your{" "}
        <Link href={WALLET_PATH} className="underline">
          wallet
        </Link>{" "}
        before closing your account.
      </p>
    ) : (
      <RadioGroup
        className="mt-3"
        legend="Bank account for your payout"
        isLegendVisible
        value={selectedAccountId}
        onChange={onSelect}
        options={accounts.map(({ id, bankName, accountNumberLast4 }) => ({
          value: id,
          label: bankName,
          description: `Account ending ${accountNumberLast4}`,
        }))}
      />
    )}
  </div>
);
