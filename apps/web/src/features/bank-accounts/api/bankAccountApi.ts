import { apiClient } from "@/shared/lib/apiClient";

import {
  type BankAccount,
  bankAccountListSchema,
  type BankQrPreview,
  bankQrPreviewSchema,
  type CreateBankAccountResult,
  createBankAccountResultSchema,
  type NewBankAccountSubmission,
  OwnerType,
  type OwnerTypeValue,
  type SetDefaultBankAccountInput,
} from "./bankAccountSchemas";

const BASE_PATH: Record<OwnerTypeValue, string> = {
  [OwnerType.CREATOR]: "/bank-accounts",
  [OwnerType.BUSINESS]: "/brand-bank-accounts",
};

const BRAND_BANK_DETAILS_CODE_PATH = "/brand-bank-accounts/confirmation-code";
const BANK_QR_PREVIEW_PATH = "/bank-qr-verification/preview";

export const bankAccountApi = {
  async list(ownerType: OwnerTypeValue): Promise<BankAccount[]> {
    const res = await apiClient.get<BankAccount[]>(BASE_PATH[ownerType]);
    return bankAccountListSchema.parse(res.data);
  },

  async create(
    ownerType: OwnerTypeValue,
    submission: NewBankAccountSubmission,
  ): Promise<CreateBankAccountResult> {
    const res = await apiClient.post<CreateBankAccountResult>(BASE_PATH[ownerType], submission);
    return createBankAccountResultSchema.parse(res.data);
  },

  async setDefault(
    ownerType: OwnerTypeValue,
    { id, code }: SetDefaultBankAccountInput,
  ): Promise<void> {
    await apiClient.patch(`${BASE_PATH[ownerType]}/${id}/default`, code ? { code } : undefined);
  },

  async sendBankDetailsCode(): Promise<void> {
    await apiClient.post(BRAND_BANK_DETAILS_CODE_PATH);
  },

  async previewQr(qrCodeImageUrl: string): Promise<BankQrPreview> {
    const res = await apiClient.post<BankQrPreview>(BANK_QR_PREVIEW_PATH, { qrCodeImageUrl });
    return bankQrPreviewSchema.parse(res.data);
  },
};
