"use client";

import { useApiMutation } from "@outfiqe/hooks";

import type { ApiClientError } from "@/shared/lib/apiClient";

import { bankAccountApi } from "../api/bankAccountApi";
import type { OwnerTypeValue, SetDefaultBankAccountInput } from "../api/bankAccountSchemas";

export const useSetDefaultBankAccount = (ownerType: OwnerTypeValue) =>
  useApiMutation<void, ApiClientError, SetDefaultBankAccountInput>({
    mutationFn: (input) => bankAccountApi.setDefault(ownerType, input),
    invalidateKeys: [["bank-accounts", ownerType]],
  });
