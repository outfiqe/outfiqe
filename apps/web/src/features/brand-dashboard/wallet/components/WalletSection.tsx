"use client";

import { BrandEarningsTiles } from "@outfiqe/components";
import { FormBanner } from "@outfiqe/design-system";

import { OwnerType, WithdrawSection } from "@/features/withdraw";

import { useBrandPayoutSummary } from "../hooks/useBrandPayoutSummary";
import { BrandSalesHistory } from "./BrandSalesHistory";

export const WalletSection = () => {
  const { data: summary, isError } = useBrandPayoutSummary();

  return (
    <div>
      <div className="mb-6">
        {isError ? (
          <FormBanner>
            We couldn&apos;t load your wallet balance right now. Please try again.
          </FormBanner>
        ) : (
          <BrandEarningsTiles totals={summary} />
        )}
      </div>

      <WithdrawSection
        ownerType={OwnerType.BUSINESS}
        title="Wallet"
        description="Track your settlement balance and request a withdrawal to a verified bank account."
      />

      <div className="mt-8">
        <BrandSalesHistory />
      </div>
    </div>
  );
};
