"use client";

import { DownloadDataButton } from "./DownloadDataButton";
import { PrivacySection } from "./PrivacySection";

export const DataExportSection = () => (
  <PrivacySection
    title="Download your data"
    description="A JSON file with the information held about your account."
  >
    <DownloadDataButton />
  </PrivacySection>
);
