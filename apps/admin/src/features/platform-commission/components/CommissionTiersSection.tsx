import { Button, FormBanner, Input, Skeleton } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { formatDate } from "@outfiqe/utils";
import { useQuery } from "@tanstack/react-query";
import { type FormEvent, useRef, useState } from "react";

import { SkeletonButton } from "@/components/SkeletonControls";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { getErrorMessage } from "@/lib/errorMessages";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";

import {
  type CreateBandInput,
  type CreateCommissionRuleInput,
  platformCommissionApi,
} from "../api/platformCommissionApi";
import type { PlatformCommissionTier } from "../api/platformCommissionSchemas";
import {
  type TierRowErrors,
  type TierRowState,
  validateLadder,
  validateMinimumFee,
} from "../schemas/ladder.schema";
import { buildFeePreviewRows } from "../utils/feePreview.utils";

const RULES_QUERY_KEY = ["admin-platform-commission-rules"];
const LADDER_FLOOR_PRICE = 0;
const DEFAULT_MINIMUM_FEE = 0;

const tierRowFor = (tier: PlatformCommissionTier): TierRowState => ({
  key: tier.id,
  minPrice: String(tier.minPrice),
  maxPrice: tier.maxPrice === null ? "" : String(tier.maxPrice),
  ratePercent: tier.ratePercent === null ? "" : String(tier.ratePercent),
});

const emptyTierRow = (key: string, minPrice: string): TierRowState => ({
  key,
  minPrice,
  maxPrice: "",
  ratePercent: "",
});

const toCreateBandInput = (tierRow: TierRowState): CreateBandInput => ({
  minPrice: Number(tierRow.minPrice),
  maxPrice: tierRow.maxPrice === "" ? null : Number(tierRow.maxPrice),
  ratePercent: Number(tierRow.ratePercent),
});

const TIER_ROW_SKELETON_COUNT = 3;
const TIER_FIELD_SKELETONS = [
  { label: "Min price (Rs.)", inputClass: "w-28" },
  { label: "Max price (Rs.)", inputClass: "w-28" },
  { label: "Commission (%)", inputClass: "w-24" },
];

const TierRowSkeleton = () => (
  <div
    className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4"
    aria-hidden
  >
    {TIER_FIELD_SKELETONS.map(({ label, inputClass }) => (
      <div key={label} className="space-y-1.5">
        <label className="block text-xs text-muted-foreground">{label}</label>
        <Skeleton className={`h-11 rounded-lg ${inputClass}`} />
      </div>
    ))}
    <SkeletonButton variant="ghost" size="sm" label="Remove" />
  </div>
);

const FIELD_LABEL_CLASS = "block text-xs text-muted-foreground";
const FIELD_ERROR_CLASS = "text-xs text-destructive";

const TierRowFields = ({
  tierRow,
  errors,
  onChange,
  onRemove,
}: {
  tierRow: TierRowState;
  errors: TierRowErrors;
  onChange: (tierRow: TierRowState) => void;
  onRemove: () => void;
}) => {
  const idPrefix = `tier-${tierRow.key}`;

  const numberField = (
    field: "minPrice" | "maxPrice" | "ratePercent",
    label: string,
    widthClass: string,
    placeholder?: string,
  ) => (
    <div className="space-y-1.5">
      <label htmlFor={`${idPrefix}-${field}`} className={FIELD_LABEL_CLASS}>
        {label}
      </label>
      <Input
        id={`${idPrefix}-${field}`}
        inputMode="decimal"
        placeholder={placeholder}
        value={tierRow[field]}
        aria-invalid={errors[field] ? true : undefined}
        onChange={(e) => onChange({ ...tierRow, [field]: e.target.value })}
        className={widthClass}
      />
      {errors[field] && (
        <p className={FIELD_ERROR_CLASS} role="alert">
          {errors[field]}
        </p>
      )}
    </div>
  );

  return (
    <div className="flex flex-wrap items-start gap-3 rounded-xl border border-border bg-card p-4">
      {numberField("minPrice", "Min price (Rs.)", "w-28")}
      {numberField("maxPrice", "Max price (Rs.)", "w-28", "No limit")}
      {numberField("ratePercent", "Commission (%)", "w-24")}
      <Button type="button" variant="ghost" size="sm" onClick={onRemove} className="mt-[22px]">
        Remove
      </Button>
    </div>
  );
};

const FeePreview = ({
  tierRows,
  minimumFeeText,
}: {
  tierRows: TierRowState[];
  minimumFeeText: string;
}) => {
  const previewRows = buildFeePreviewRows(tierRows, minimumFeeText);

  return (
    <section aria-labelledby="commission-preview-heading" className="space-y-2">
      <h3 id="commission-preview-heading" className="text-sm font-semibold text-foreground">
        What these rates charge on one item
      </h3>
      {previewRows ? (
        <table className="w-full max-w-md text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th scope="col" className="py-1 font-normal">
                Item price
              </th>
              <th scope="col" className="py-1 font-normal">
                Outfiqe fee
              </th>
              <th scope="col" className="py-1 font-normal">
                Brand keeps
              </th>
            </tr>
          </thead>
          <tbody>
            {previewRows.map(({ unitPrice, platformFee, brandShare }) => (
              <tr key={unitPrice} className="border-t border-border">
                <td className="py-1.5">Rs. {unitPrice.toLocaleString()}</td>
                <td className="py-1.5">Rs. {platformFee.toLocaleString()}</td>
                <td className="py-1.5">Rs. {brandShare.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-sm text-muted-foreground">
          Fill in every band and the minimum fee to see a preview.
        </p>
      )}
    </section>
  );
};

export const CommissionTiersSection = () => {
  const { canUse } = usePlatformPermissions();
  const canManageCommissions = canUse(PLATFORM_MANAGE_PERMISSION.COMMISSIONS);
  const nextTierRowKey = useRef(0);

  const { data: rules, isLoading } = useQuery({
    queryKey: RULES_QUERY_KEY,
    queryFn: platformCommissionApi.listRules,
  });
  const activeRule = rules?.find((rule) => rule.isActive) ?? null;

  const [tierRows, setTierRows] = useState<TierRowState[] | null>(null);
  const [rowErrorsByKey, setRowErrorsByKey] = useState<Record<string, TierRowErrors>>({});
  const [ladderError, setLadderError] = useState<string | null>(null);
  const [minimumFeeEdit, setMinimumFeeEdit] = useState<string | null>(null);
  const [minimumFeeError, setMinimumFeeError] = useState<string | null>(null);
  const minimumFeeText =
    minimumFeeEdit ?? String(activeRule?.minimumFeePerUnit ?? DEFAULT_MINIMUM_FEE);
  const activeTierRows =
    tierRows ??
    (activeRule
      ? activeRule.tiers.map(tierRowFor)
      : [emptyTierRow("new-0", String(LADDER_FLOOR_PRICE))]);

  const createRule = useApiMutation({
    mutationFn: (input: CreateCommissionRuleInput) => platformCommissionApi.createRule(input),
    invalidateKeys: [RULES_QUERY_KEY],
    successMessage: "New commission ladder saved.",
    onSuccess: (rule) => {
      setTierRows(rule.tiers.map(tierRowFor));
      setMinimumFeeEdit(String(rule.minimumFeePerUnit));
      setMinimumFeeError(null);
      setRowErrorsByKey({});
      setLadderError(null);
    },
  });

  const updateTierRow = (key: string, updatedTierRow: TierRowState) => {
    setTierRows(activeTierRows.map((tierRow) => (tierRow.key === key ? updatedTierRow : tierRow)));
  };

  const removeTierRow = (key: string) => {
    setTierRows(activeTierRows.filter((tierRow) => tierRow.key !== key));
  };

  const addTierRow = () => {
    const lastTierRow = activeTierRows[activeTierRows.length - 1];
    nextTierRowKey.current += 1;
    setTierRows([
      ...activeTierRows,
      emptyTierRow(
        `new-${nextTierRowKey.current}`,
        lastTierRow?.maxPrice ?? String(LADDER_FLOOR_PRICE),
      ),
    ]);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const { rowErrorsByKey: foundRowErrors, ladderError: foundLadderError } =
      validateLadder(activeTierRows);
    const foundMinimumFeeError = validateMinimumFee(minimumFeeText);
    setRowErrorsByKey(foundRowErrors);
    setLadderError(foundLadderError);
    setMinimumFeeError(foundMinimumFeeError);
    if (Object.keys(foundRowErrors).length > 0 || foundLadderError || foundMinimumFeeError) return;

    createRule.mutate({
      tiers: activeTierRows.map(toCreateBandInput),
      minimumFeePerUnit: Number(minimumFeeText),
    });
  };

  return (
    <div>
      <h2 className="font-display text-lg font-bold text-foreground">Commission bands</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Each part of an item&apos;s price pays its band&apos;s rate. The fee is worked out for one
        item, raised to the minimum fee if it comes out lower, then multiplied by the quantity.
        Bands must start at Rs. 0, be contiguous, and the top band must be open-ended. Saving
        replaces the entire ladder as a new version — existing orders keep the fee they were charged
        at checkout.
      </p>
      {activeRule && (
        <p className="mt-1 text-xs text-muted-foreground">
          Active since {formatDate(activeRule.createdAt)}.
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-3">
        <fieldset disabled={!canManageCommissions} className="contents">
          {isLoading &&
            Array.from({ length: TIER_ROW_SKELETON_COUNT }, (_unused, rowIndex) => (
              <TierRowSkeleton key={rowIndex} />
            ))}

          {!isLoading &&
            activeTierRows.map((tierRow) => (
              <TierRowFields
                key={tierRow.key}
                tierRow={tierRow}
                errors={rowErrorsByKey[tierRow.key] ?? {}}
                onChange={(updatedTierRow) => updateTierRow(tierRow.key, updatedTierRow)}
                onRemove={() => removeTierRow(tierRow.key)}
              />
            ))}

          {!isLoading && (
            <div className="space-y-1.5">
              <label htmlFor="minimum-fee-per-unit" className={FIELD_LABEL_CLASS}>
                Minimum fee per item (Rs.)
              </label>
              <Input
                id="minimum-fee-per-unit"
                inputMode="numeric"
                value={minimumFeeText}
                aria-invalid={minimumFeeError ? true : undefined}
                onChange={(e) => setMinimumFeeEdit(e.target.value)}
                className="w-28"
              />
              {minimumFeeError && (
                <p className={FIELD_ERROR_CLASS} role="alert">
                  {minimumFeeError}
                </p>
              )}
            </div>
          )}

          {!isLoading && <FeePreview tierRows={activeTierRows} minimumFeeText={minimumFeeText} />}

          {canManageCommissions && !isLoading && (
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="outline" size="sm" onClick={addTierRow}>
                Add band
              </Button>
              <Button type="submit" isLoading={createRule.isPending}>
                Save as new version
              </Button>
            </div>
          )}

          {ladderError && <FormBanner>{ladderError}</FormBanner>}
          {createRule.isError && <FormBanner>{getErrorMessage(createRule.error)}</FormBanner>}
        </fieldset>
      </form>
    </div>
  );
};
