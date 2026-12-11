"use client";

import { Button, FormBanner } from "@outfiqe/design-system";

import { useDataExport } from "../hooks/useDataExport";

export const DownloadDataButton = () => {
  const dataExport = useDataExport();

  return (
    <>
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
    </>
  );
};
