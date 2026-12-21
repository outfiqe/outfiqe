"use client";

import { BUSINESS_DETAILS_GAP_MESSAGES, type BusinessDetailsGap } from "@outfiqe/utils";
import Link from "next/link";

import { COMPLIANCE_PATH } from "@/features/brand-compliance/constants/brandCompliance.constants";

type BusinessDetailsRequiredNoticeProps = { gap: BusinessDetailsGap };

export const BusinessDetailsRequiredNotice = ({ gap }: BusinessDetailsRequiredNoticeProps) => (
  <div
    role="status"
    className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4"
  >
    <p className="text-sm text-foreground">{BUSINESS_DETAILS_GAP_MESSAGES[gap]}</p>
    <Link
      href={COMPLIANCE_PATH}
      className="cursor-pointer text-sm font-semibold text-primary-strong underline-offset-4 hover:underline"
    >
      Open business details
    </Link>
  </div>
);
