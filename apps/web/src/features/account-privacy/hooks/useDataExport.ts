"use client";

import { useMutation } from "@tanstack/react-query";

import type { ApiClientError } from "@/shared/lib/apiClient";

import { accountPrivacyApi } from "../api/accountPrivacyApi";
import { downloadJsonFile } from "../utils/downloadJsonFile";

const DATA_EXPORT_FILE_NAME = "outfiqe-my-data.json";

export const useDataExport = () =>
  useMutation<unknown, ApiClientError>({
    mutationFn: accountPrivacyApi.exportData,
    onSuccess: (exportedData) => downloadJsonFile(exportedData, DATA_EXPORT_FILE_NAME),
  });
