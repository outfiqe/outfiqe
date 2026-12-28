import type { StatusDescription } from "@outfiqe/components";

import type { InvoiceStatusValue } from "../api/billingSchemas";

export const INVOICE_STATUS_DESCRIPTION: Record<InvoiceStatusValue, StatusDescription> = {
  OPEN: { label: "Unpaid", tone: "neutral" },
  PAID: { label: "Paid", tone: "positive" },
  VOID: { label: "Voided", tone: "negative" },
};
