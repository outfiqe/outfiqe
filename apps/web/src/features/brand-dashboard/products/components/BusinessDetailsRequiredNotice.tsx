"use client";

import Link from "next/link";

import { COMPLIANCE_PATH } from "@/features/brand-compliance/constants/brandCompliance.constants";

import type { BusinessDetailsGap } from "../utils/businessDetails";

const GAP_MESSAGES: Record<BusinessDetailsGap, string> = {
  NOT_ADDED: "Add your business details before adding a product.",
  SENT_BACK: "Your business details were sent back. Update them before adding a product.",
};

type BusinessDetailsRequiredNoticeProps = { gap: BusinessDetailsGap };

export const BusinessDetailsRequiredNotice = ({ gap }: BusinessDetailsRequiredNoticeProps) => (
  <div
    role="status"
    className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4"
  >
    <p className="text-sm text-foreground">{GAP_MESSAGES[gap]}</p>
    <Link
      href={COMPLIANCE_PATH}
      className="cursor-pointer text-sm font-semibold text-primary-strong underline-offset-4 hover:underline"
    >
      Open business details
    </Link>
  </div>
);
