import { formatDateTime } from "@outfiqe/utils";

import { EMPTY_VALUE_TEXT } from "../../constants/compliance.constants";
import type { VerificationRecord } from "../api/verificationsSchemas";
import { BUSINESS_TYPE_LABELS } from "../constants/verification.constants";

const toDetailRows = (verification: VerificationRecord): [string, string][] => [
  ["Legal name", verification.legalName],
  ["Business type", BUSINESS_TYPE_LABELS[verification.businessType]],
  ["Registration number", verification.registrationNumber],
  ["Registration authority", verification.registrationAuthority],
  ["PAN number", verification.panNumber],
  ["VAT registered", verification.isVatRegistered ? "Yes" : "No"],
  ["VAT number", verification.vatNumber ?? EMPTY_VALUE_TEXT],
  ["Registered address", verification.registeredAddress],
  ["Representative", `${verification.representativeName}, ${verification.representativeRole}`],
  ["Representative phone", verification.representativePhone],
  ["Representative email", verification.representativeEmail],
  ["Complaint contact", verification.complaintContact],
  ["Return terms", verification.returnTerms],
  ["Submitted", formatDateTime(verification.submittedAt)],
  ["Reviewed", formatDateTime(verification.reviewedAt)],
];

export const VerificationDetails = ({ verification }: { verification: VerificationRecord }) => (
  <dl className="grid gap-x-6 gap-y-3 rounded-xl border border-border bg-card p-4 text-sm sm:grid-cols-2">
    {toDetailRows(verification).map(([label, value]) => (
      <div key={label} className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="whitespace-pre-wrap break-words text-foreground">{value}</dd>
      </div>
    ))}
  </dl>
);
