import type { SizeStandard } from "@outfiqe/client";
import { BrandSizeStandardFormModal } from "@outfiqe/components";

import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";

import { sizeStandardsApi } from "../api/sizeStandardsApi";

type SizeStandardFormModalProps = {
  sizeStandard?: SizeStandard;
  onSaved?: (sizeStandard: SizeStandard) => void;
  onClose: () => void;
};

export const SizeStandardFormModal = (formProps: SizeStandardFormModalProps) => (
  <BrandSizeStandardFormModal
    {...formProps}
    sizeStandardsApi={sizeStandardsApi}
    describeSaveError={getBrandActionErrorMessage}
  />
);
