"use client";

import { BrandProductAudienceReminder } from "@outfiqe/components";

import { useAuth } from "@/features/auth";
import { brandPlatformComponents } from "@/shared/components/brandPlatformComponents";
import { getErrorMessage } from "@/shared/lib/errorMessages";

import { brandProductsApi } from "../api/brandProductsApi";

export const ProductAudienceReminder = () => {
  const { isAuthenticated } = useAuth();

  return (
    <BrandProductAudienceReminder
      ImageComponent={brandPlatformComponents.ImageComponent}
      brandProductsApi={brandProductsApi}
      isEnabled={isAuthenticated}
      describeLoadError={getErrorMessage}
      describeSaveError={getErrorMessage}
    />
  );
};
