"use client";

import { Button, DateInput, Input, Label, Modal, Select, toast } from "@outfiqe/design-system";
import { isPastDateInputValue, toDateInputValue, toDayEndIso } from "@outfiqe/utils";
import { useState } from "react";

import { getErrorMessage } from "@/shared/lib/errorMessages";

import type { BrandProduct } from "../api/brandProductsSchemas";
import {
  useRemoveProductDiscount,
  useSetProductDiscount,
  useUpdateProductDiscount,
} from "../hooks/useProductDiscount";
import { isDiscountNotFoundError } from "../utils/discountErrors";

type DiscountModalProps = {
  product: BrandProduct | null;
  onClose: () => void;
};

const PERCENT_BASIS_POINTS_PER_PERCENT = 100;
const DEFAULT_PERCENT_OFF = 20;

export const DiscountModal = ({ product, onClose }: DiscountModalProps) => {
  const setDiscount = useSetProductDiscount();
  const updateDiscount = useUpdateProductDiscount();
  const removeDiscount = useRemoveProductDiscount();

  const existing = product?.activeDiscount ?? null;
  const [discountType, setDiscountType] = useState<"PERCENT" | "FIXED">(
    existing?.discountType ?? "PERCENT",
  );
  const [percentOff, setPercentOff] = useState(
    existing?.percentBasisPoints
      ? existing.percentBasisPoints / PERCENT_BASIS_POINTS_PER_PERCENT
      : DEFAULT_PERCENT_OFF,
  );
  const [fixedAmount, setFixedAmount] = useState(existing?.fixedAmount ?? 0);
  const [endsAt, setEndsAt] = useState(existing?.endsAt?.slice(0, 10) ?? "");

  const hasPastEndDate = isPastDateInputValue(endsAt);
  const isPending = setDiscount.isPending || updateDiscount.isPending || removeDiscount.isPending;

  if (!product) return null;

  const close = () => {
    setDiscountType("PERCENT");
    setPercentOff(DEFAULT_PERCENT_OFF);
    setFixedAmount(0);
    setEndsAt("");
    onClose();
  };

  const submit = async () => {
    const amountFields = {
      percentBasisPoints:
        discountType === "PERCENT"
          ? Math.round(percentOff * PERCENT_BASIS_POINTS_PER_PERCENT)
          : undefined,
      fixedAmount: discountType === "FIXED" ? fixedAmount : undefined,
    };
    const endsAtIso = endsAt ? toDayEndIso(endsAt) : null;
    const createInput = {
      discountType,
      ...amountFields,
      startsAt: new Date().toISOString(),
      endsAt: endsAtIso,
    };

    try {
      let createdFresh = false;
      if (existing) {
        try {
          await updateDiscount.mutateAsync({
            productId: product.id,
            input: { discountType, ...amountFields, endsAt: endsAtIso },
          });
        } catch (updateError) {
          if (!isDiscountNotFoundError(updateError)) throw updateError;
          await setDiscount.mutateAsync({ productId: product.id, input: createInput });
          createdFresh = true;
        }
      } else {
        await setDiscount.mutateAsync({ productId: product.id, input: createInput });
      }
      toast.success(existing && !createdFresh ? "Discount updated" : "Discount created");
      close();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const remove = async () => {
    try {
      await removeDiscount.mutateAsync(product.id);
      toast.success("Discount removed");
      close();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  return (
    <Modal
      open
      onClose={close}
      title={`Sale price — ${product.name}`}
      description={`List price Rs. ${product.price.toLocaleString()}`}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          {existing ? (
            <Button
              variant="outline"
              onClick={() => void remove()}
              disabled={isPending}
              isLoading={removeDiscount.isPending}
              className="border-destructive text-destructive hover:bg-destructive hover:text-white"
            >
              Remove discount
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button onClick={() => void submit()} disabled={isPending || hasPastEndDate}>
              {setDiscount.isPending || updateDiscount.isPending
                ? "Saving…"
                : existing
                  ? "Save changes"
                  : "Start sale"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <Label htmlFor="discount-type">Discount type</Label>
          <Select
            id="discount-type"
            value={discountType}
            onChange={(event) => setDiscountType(event.target.value as "PERCENT" | "FIXED")}
          >
            <option value="PERCENT">Percent off</option>
            <option value="FIXED">Fixed amount off</option>
          </Select>
        </div>

        {discountType === "PERCENT" ? (
          <div>
            <Label htmlFor="percent-off">Percent off</Label>
            <Input
              id="percent-off"
              type="number"
              min={1}
              max={70}
              value={percentOff}
              onChange={(event) => setPercentOff(Number(event.target.value))}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Rs. {Math.round(product.price * (1 - percentOff / 100)).toLocaleString()} effective
              price
            </p>
          </div>
        ) : (
          <div>
            <Label htmlFor="fixed-amount">Amount off (Rs.)</Label>
            <Input
              id="fixed-amount"
              type="number"
              min={1}
              max={product.price - 1}
              value={fixedAmount}
              onChange={(event) => setFixedAmount(Number(event.target.value))}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Rs. {Math.max(product.price - fixedAmount, 1).toLocaleString()} effective price
            </p>
          </div>
        )}

        <div>
          <Label htmlFor="ends-at">Ends on (optional)</Label>
          <DateInput
            id="ends-at"
            min={toDateInputValue()}
            aria-invalid={hasPastEndDate}
            value={endsAt}
            onChange={(event) => setEndsAt(event.target.value)}
          />
          {hasPastEndDate && (
            <p role="alert" className="mt-1 text-xs text-destructive">
              The end date can&apos;t be in the past.
            </p>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            Leave blank to run until you remove it.
          </p>
        </div>
      </div>
    </Modal>
  );
};
