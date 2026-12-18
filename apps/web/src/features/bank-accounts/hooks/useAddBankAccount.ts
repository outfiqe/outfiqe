"use client";

import { useApiMutation } from "@outfiqe/hooks";

import type { ApiClientError } from "@/shared/lib/apiClient";

import { bankAccountApi } from "../api/bankAccountApi";
import type {
  CreateBankAccountResult,
  NewBankAccountSubmission,
  OwnerTypeValue,
} from "../api/bankAccountSchemas";

export const useAddBankAccount = (ownerType: OwnerTypeValue) =>
  useApiMutation<CreateBankAccountResult, ApiClientError, NewBankAccountSubmission>({
    mutationFn: (submission) => bankAccountApi.create(ownerType, submission),
    invalidateKeys: [["bank-accounts", ownerType]],
  });
