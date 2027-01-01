import { BrandProductAudienceReminder } from "@outfiqe/components";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";
import { getErrorMessage } from "@/lib/errorMessages";

import { brandProductsApi } from "../api/brandProductsApi";

type ProductAudienceReminderProps = {
  labellingBlockedReason?: string;
};

export const ProductAudienceReminder = ({
  labellingBlockedReason,
}: ProductAudienceReminderProps) => (
  <BrandProductAudienceReminder
    ImageComponent={brandPlatformComponents.ImageComponent}
    brandProductsApi={brandProductsApi}
    labellingBlockedReason={labellingBlockedReason}
    describeLoadError={getErrorMessage}
    describeSaveError={getBrandActionErrorMessage}
  />
);
