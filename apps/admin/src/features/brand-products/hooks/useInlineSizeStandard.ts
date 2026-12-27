import { useRef, useState } from "react";
import type { UseFormReturn } from "react-hook-form";

import type { SizeStandard } from "@/features/brand-size-standards/api/sizeStandardsSchemas";

import type { ProductFormValues } from "../schemas/productForm.schema";
import { toSizeRows } from "../utils/productSizes.utils";

export const useInlineSizeStandard = (form: UseFormReturn<ProductFormValues>) => {
  const [isCreatingSizeStandard, setIsCreatingSizeStandard] = useState(false);
  const openerRef = useRef<Element | null>(null);

  const openSizeStandardForm = () => {
    openerRef.current = document.activeElement;
    setIsCreatingSizeStandard(true);
  };

  const closeSizeStandardForm = () => {
    setIsCreatingSizeStandard(false);
    const opener = openerRef.current;
    requestAnimationFrame(() => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
      else form.setFocus("sizeStandardId");
    });
  };

  const selectCreatedSizeStandard = (sizeStandard: SizeStandard) => {
    form.setValue("sizeStandardId", sizeStandard.id, {
      shouldValidate: form.formState.isSubmitted,
    });
    form.setValue("sizes", toSizeRows(sizeStandard));
  };

  return {
    isCreatingSizeStandard,
    openSizeStandardForm,
    closeSizeStandardForm,
    selectCreatedSizeStandard,
  };
};
