"use client";

import { Button, FormBanner } from "@outfiqe/design-system";

import { useDataExport } from "../hooks/useDataExport";
import { PrivacySection } from "./PrivacySection";

export const DataExportSection = () => {
  const dataExport = useDataExport();

  return (
    <PrivacySection
      title="Download your data"
      description="A JSON file with the information held about your account."
    >
      {dataExport.isError && <FormBanner>{dataExport.error.message}</FormBanner>}
      {dataExport.isSuccess && <FormBanner tone="success">Your file has downloaded.</FormBanner>}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={dataExport.isPending}
        isLoading={dataExport.isPending}
        onClick={() => dataExport.mutate()}
      >
        Download my data
      </Button>
    </PrivacySection>
  );
};
