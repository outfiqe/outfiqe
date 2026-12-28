import type { AdminPageSkeletonSpec } from "./adminPageSkeleton.types";
import { FEATURES_DIR, ROW_COUNT } from "./pageSkeletonSpecs.constants";

const COMPLIANCE_DIR = `${FEATURES_DIR}/compliance`;

export const compliancePageSkeletonSpecs: Record<string, AdminPageSkeletonSpec> = {
  "/compliance": {
    title: "Brand verification",
    description: "Business details brands have sent for review.",
    blocks: [
      { kind: "selectBar", options: ["Awaiting review"] },
      { kind: "table", headers: ["Brand", "Legal name", "Status", "Selling", "Submitted"] },
    ],
    sourceFiles: [
      `${COMPLIANCE_DIR}/verifications/components/VerificationQueuePage.tsx`,
      `${COMPLIANCE_DIR}/verifications/constants/verification.constants.ts`,
    ],
  },
  "/compliance/agreements": {
    title: "Agreements",
    description: "The documents shoppers, muses and brands read and accept.",
    blocks: [
      { kind: "selectBar", options: ["Terms of service"] },
      { kind: "table", headers: ["Version", "Title", "Status", "Takes effect"] },
    ],
    sourceFiles: [
      `${COMPLIANCE_DIR}/agreements/components/AgreementsPage.tsx`,
      `${COMPLIANCE_DIR}/constants/policyDocuments.ts`,
    ],
  },
  "/compliance/acceptances": {
    title: "Acceptance records",
    description: "Who accepted which version of a document, and when.",
    blocks: [
      { kind: "selectBar", options: ["All documents"] },
      {
        kind: "table",
        headers: ["Person", "Document", "Brand", "Where", "IP address", "Accepted"],
      },
    ],
    sourceFiles: [`${COMPLIANCE_DIR}/acceptances/components/AcceptanceRecordsPage.tsx`],
  },
  "/compliance/business-details": {
    title: "Business details",
    description:
      "Filled details are shown to visitors and on order receipts. Empty ones are left out.",
    blocks: [
      {
        kind: "formCard",
        layout: "stacked",
        fields: [
          { label: "Legal name", width: "large" },
          { label: "Registered address", width: "large" },
          { label: "Registration number", width: "large" },
          { label: "Registration authority", width: "large" },
        ],
        submitLabel: "Save details",
      },
    ],
    sourceFiles: [`${COMPLIANCE_DIR}/business-details/components/BusinessDetailsPage.tsx`],
  },
  "/compliance/selling-requirements": {
    title: "Selling requirements",
    description:
      "When this is on, a brand sells only once its business details are verified and it has accepted the seller agreement.",
    blocks: [
      {
        kind: "tiles",
        labels: ["Active brands", "Not meeting the requirements", "On hold now"],
      },
    ],
    sourceFiles: [`${COMPLIANCE_DIR}/selling-requirements/components/SellingRequirementsPage.tsx`],
  },
  "/compliance/account-closures": {
    title: "Account closures",
    description: "People who asked for their account to be closed.",
    blocks: [
      { kind: "filterTabs", labels: ["Waiting", "Completed", "Cancelled", "Reopened"] },
      { kind: "cardRows", count: ROW_COUNT, actionLabels: ["Complete", "Cancel request"] },
    ],
    sourceFiles: [`${COMPLIANCE_DIR}/account-closures/components/AccountClosuresPage.tsx`],
  },
};
