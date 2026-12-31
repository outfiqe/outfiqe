import { formatRupees } from "@outfiqe/utils";

import {
  emailButtonHtml,
  emailEyebrow,
  emailHeading,
  emailLede,
  emailMetaTable,
  emailStatusPill,
  emailText,
  renderEmailLayout,
} from "./layout.js";

type OrderConfirmationInput = {
  orderId: string;
  total: number;
  paymentMethod: string;
};

export const orderConfirmationTemplate = (
  input: OrderConfirmationInput,
): { subject: string; html: string } => ({
  subject: `Order placed: ${input.orderId}`,
  html: renderEmailLayout({
    preheader: `Your Outfiqe order ${input.orderId} has been placed.`,
    bodyHtml: `
      ${emailEyebrow("Order")}
      ${emailHeading("Order placed")}
      ${emailLede("We've got your order and it's being prepared.")}
      ${emailMetaTable([
        { label: "Order ID", value: input.orderId },
        { label: "Amount", value: formatRupees(input.total) },
        { label: "Payment method", value: input.paymentMethod },
      ])}
    `,
  }),
});

type NewOrderNotificationInput = {
  orderId: string;
  total: number;
};

export const newOrderNotificationTemplate = (
  input: NewOrderNotificationInput,
): { subject: string; html: string } => ({
  subject: `New order: ${input.orderId}`,
  html: renderEmailLayout({
    preheader: `A new order came in.`,
    bodyHtml: `
      ${emailEyebrow("New order")}
      ${emailHeading("New order")}
      ${emailMetaTable([
        { label: "Order ID", value: input.orderId },
        { label: "Amount", value: formatRupees(input.total) },
      ])}
    `,
  }),
});

type PaymentSettledInput = {
  orderId: string;
  total: number;
};

export const paymentSettledTemplate = (
  input: PaymentSettledInput,
): { subject: string; html: string } => ({
  subject: `Payment received: ${input.orderId}`,
  html: renderEmailLayout({
    preheader: `Payment received for order ${input.orderId}.`,
    bodyHtml: `
      ${emailStatusPill("Payment received", "success")}
      ${emailHeading("Payment received")}
      ${emailMetaTable([
        { label: "Order ID", value: input.orderId },
        { label: "Amount", value: formatRupees(input.total) },
      ])}
    `,
  }),
});

type OrderCancelledInput = {
  orderId: string;
  total: number;
  refunded: boolean;
};

export const orderCancelledTemplate = (
  input: OrderCancelledInput,
): { subject: string; html: string } => ({
  subject: `Order cancelled: ${input.orderId}`,
  html: renderEmailLayout({
    preheader: `Order ${input.orderId} has been cancelled.`,
    bodyHtml: `
      ${emailStatusPill("Cancelled", "destructive")}
      ${emailHeading("Order cancelled")}
      ${emailMetaTable([
        { label: "Order ID", value: input.orderId },
        { label: "Amount", value: formatRupees(input.total) },
        ...(input.refunded ? [{ label: "Refund", value: "Refunded to you" }] : []),
      ])}
    `,
  }),
});

type RefundFailedInput = {
  orderId: string;
  total: number;
};

export const refundFailedTemplate = (
  input: RefundFailedInput,
): { subject: string; html: string } => ({
  subject: `Action needed: refund order ${input.orderId}`,
  html: renderEmailLayout({
    preheader: `A refund on order ${input.orderId} needs paying by hand.`,
    bodyHtml: `
      ${emailStatusPill("Action needed", "destructive")}
      ${emailHeading("Refund needs paying by hand")}
      ${emailText("This refund couldn't be paid back automatically. Pay it from the refund queue in the admin panel.")}
      ${emailMetaTable([
        { label: "Order ID", value: input.orderId },
        { label: "Amount", value: formatRupees(input.total) },
      ])}
    `,
  }),
});

type RefundDetailsNeededInput = {
  orderId: string;
  amount: number;
  orderUrl: string;
  isReminder: boolean;
};

export const refundDetailsNeededTemplate = (
  input: RefundDetailsNeededInput,
): { subject: string; html: string } => ({
  subject: input.isReminder
    ? `Reminder: where should we send your ${formatRupees(input.amount)} refund?`
    : `Where should we send your ${formatRupees(input.amount)} refund?`,
  html: renderEmailLayout({
    preheader: "Tell us where to send your refund.",
    bodyHtml: `
      ${emailEyebrow("Refund")}
      ${emailHeading("Where should we send your refund?")}
      ${emailLede("We owe you a refund we can't send back to your payment automatically. Tell us your Khalti, eSewa or bank details and we'll send it.")}
      ${emailMetaTable([
        { label: "Order ID", value: input.orderId },
        { label: "Refund", value: formatRupees(input.amount) },
      ])}
      ${emailButtonHtml("Add refund details", input.orderUrl)}
    `,
  }),
});

type WithdrawRequestReceivedInput = {
  ownerName: string;
  ownerType: string;
  amount: number;
  reviewUrl: string;
};

export const withdrawRequestReceivedInternalTemplate = (
  input: WithdrawRequestReceivedInput,
): { subject: string; html: string } => ({
  subject: `New withdrawal request: ${formatRupees(input.amount)} (${input.ownerName})`,
  html: renderEmailLayout({
    preheader: `${input.ownerName} requested a withdrawal of ${formatRupees(input.amount)}.`,
    bodyHtml: `
      ${emailEyebrow("Withdrawal request")}
      ${emailHeading(formatRupees(input.amount))}
      ${emailMetaTable([
        { label: "From", value: input.ownerName },
        { label: "Type", value: input.ownerType },
        { label: "Amount", value: formatRupees(input.amount) },
      ])}
      ${emailButtonHtml("Review in admin panel", input.reviewUrl)}
    `,
  }),
});

type BrandCancellationRequestedInput = {
  orderId: string;
  brandName: string;
  reason: string;
  reviewUrl: string;
};

export const brandCancellationRequestedInternalTemplate = (
  input: BrandCancellationRequestedInput,
): { subject: string; html: string } => ({
  subject: `Action needed: ${input.brandName} asked to cancel order ${input.orderId}`,
  html: renderEmailLayout({
    preheader: `${input.brandName} wants to cancel its part of order ${input.orderId}.`,
    bodyHtml: `
      ${emailStatusPill("Action needed", "destructive")}
      ${emailHeading("A brand asked to cancel a shipment")}
      ${emailMetaTable([
        { label: "Order ID", value: input.orderId },
        { label: "Brand", value: input.brandName },
        { label: "Reason", value: input.reason },
      ])}
      ${emailButtonHtml("Review the request", input.reviewUrl)}
    `,
  }),
});

type BrandCancellationDecidedInput = {
  orderId: string;
  isApproved: boolean;
  staffNote: string | null;
};

export const brandCancellationDecidedTemplate = (
  input: BrandCancellationDecidedInput,
): { subject: string; html: string } => ({
  subject: input.isApproved
    ? `Cancellation approved for order ${input.orderId}`
    : `Cancellation declined for order ${input.orderId}`,
  html: renderEmailLayout({
    preheader: input.isApproved
      ? `We cancelled your part of order ${input.orderId} and refunded the shopper.`
      : `Please keep fulfilling your part of order ${input.orderId}.`,
    bodyHtml: `
      ${emailEyebrow("Cancellation request")}
      ${emailHeading(input.isApproved ? "Cancellation approved" : "Cancellation declined")}
      ${emailText(
        input.isApproved
          ? "We cancelled your part of this order and refunded the shopper. There is nothing more to do."
          : "Please keep fulfilling this order as normal.",
      )}
      ${emailMetaTable([
        { label: "Order ID", value: input.orderId },
        ...(input.staffNote ? [{ label: "Note from Outfiqe", value: input.staffNote }] : []),
      ])}
    `,
  }),
});
