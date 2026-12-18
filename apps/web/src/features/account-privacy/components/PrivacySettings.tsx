"use client";

import { AcceptanceHistorySection } from "./AcceptanceHistorySection";
import { AccountClosureSection } from "./AccountClosureSection";
import { AgreementDocumentsSection } from "./AgreementDocumentsSection";
import { DataExportSection } from "./DataExportSection";
import { RightsAndComplaintsSection } from "./RightsAndComplaintsSection";

export const PrivacySettings = () => (
  <>
    <AgreementDocumentsSection />
    <AcceptanceHistorySection />
    <DataExportSection />
    <RightsAndComplaintsSection />
    <AccountClosureSection />
  </>
);
