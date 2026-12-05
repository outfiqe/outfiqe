"use client";

import { Button, Skeleton } from "@outfiqe/design-system";
import type { OrderReceipt } from "@outfiqe/types";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

import { BusinessDetailList } from "@/features/business-details/components/BusinessDetailList";
import { groupBusinessDetails } from "@/features/business-details/utils/groupBusinessDetails";
import { LoadErrorNotice } from "@/shared/components/LoadErrorNotice";
import { formatRupees } from "@/shared/lib/formatRupees";
import { formatNepalDate } from "@/shared/lib/nepalFormatting";

import { ordersApi } from "../api/ordersApi";
import { ReceiptSellers } from "./ReceiptSellers";

const NO_AMOUNT = 0;

const toAmountRows = ({ amounts }: OrderReceipt) =>
  [
    { label: "Subtotal", amount: amounts.subtotal },
    { label: "Brand discounts", amount: -amounts.brandDiscountTotal },
    { label: "Platform discounts", amount: -amounts.platformDiscountTotal },
    { label: "Delivery fee", amount: amounts.deliveryFee },
    { label: "Cash on delivery fee", amount: amounts.codFee },
  ].filter(({ amount }) => amount !== NO_AMOUNT);

const toReadableValue = (value: string) => value.replaceAll("_", " ").toLowerCase();

export const OrderReceiptView = ({ orderId }: { orderId: string }) => {
  const {
    data: receipt,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["orders", orderId, "receipt"],
    queryFn: () => ordersApi.getReceipt(orderId),
  });

  if (isError && !receipt) {
    return (
      <LoadErrorNotice message="We couldn't load this receipt." onRetry={() => void refetch()} />
    );
  }

  if (!receipt) {
    return (
      <div role="status" aria-label="Loading receipt" className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  const { buyer, lines, amounts, payment, sellers, platform } = receipt;
  const { companyRows } = groupBusinessDetails(platform);

  return (
    <article className="space-y-6 text-sm text-foreground">
      <div className="flex justify-between gap-3 print:hidden">
        <Button asChild variant="outline" size="sm">
          <Link href={`/orders/${orderId}`}>Back to order</Link>
        </Button>
        <Button type="button" size="sm" onClick={() => window.print()}>
          Print
        </Button>
      </div>

      <header>
        <h1 className="font-display text-2xl font-bold">Order receipt</h1>
        <p className="text-muted-foreground">This is a receipt, not a tax invoice.</p>
        <p className="mt-2">
          Order {receipt.orderNumber} · placed {formatNepalDate(receipt.placedAt)}
          {receipt.deliveredAt && ` · delivered ${formatNepalDate(receipt.deliveredAt)}`}
        </p>
      </header>

      {companyRows.length > 0 && <BusinessDetailList rows={companyRows} />}

      <section>
        <h2 className="font-semibold">Delivered to</h2>
        <p>
          {buyer.fullName}, {buyer.phone}
        </p>
        <p>{[buyer.address, buyer.landmark, buyer.city].filter(Boolean).join(", ")}</p>
      </section>

      {lines.length === 0 ? (
        <p className="text-muted-foreground">This order has no items.</p>
      ) : (
        <table className="w-full text-left">
          <caption className="sr-only">Items in this order</caption>
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className="py-1.5 font-medium">
                Item
              </th>
              <th scope="col" className="py-1.5 font-medium">
                Qty
              </th>
              <th scope="col" className="py-1.5 font-medium">
                Unit price
              </th>
              <th scope="col" className="py-1.5 text-right font-medium">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, index) => (
              <tr key={index} className="border-b border-border align-top">
                <td className="py-1.5 pr-2">
                  {line.productName}
                  <span className="block text-muted-foreground">
                    {line.brandName} · {line.sizeLabel}
                    {line.cancelledQuantity > NO_AMOUNT && ` · ${line.cancelledQuantity} cancelled`}
                  </span>
                </td>
                <td className="py-1.5">{line.quantity}</td>
                <td className="py-1.5">{formatRupees(line.unitPrice)}</td>
                <td className="py-1.5 text-right">{formatRupees(line.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <dl className="ml-auto max-w-xs space-y-1">
        {toAmountRows(receipt).map(({ label, amount }) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{label}</dt>
            <dd>{formatRupees(amount)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 font-semibold">
          <dt>Total</dt>
          <dd>{formatRupees(amounts.total)}</dd>
        </div>
        {amounts.refundedAmount > NO_AMOUNT && (
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Refunded</dt>
            <dd>{formatRupees(amounts.refundedAmount)}</dd>
          </div>
        )}
      </dl>

      <p>
        Payment: {toReadableValue(payment.method)} ({toReadableValue(payment.status)}) · amounts in{" "}
        {receipt.currency}
      </p>

      <ReceiptSellers sellers={sellers} />
    </article>
  );
};
