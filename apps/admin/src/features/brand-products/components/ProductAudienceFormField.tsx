import { ProductAudienceField } from "@outfiqe/components";
import { FormField } from "@outfiqe/design-system";
import { useFormContext } from "react-hook-form";

import type { ProductFormValues } from "../schemas/productForm.schema";

const FOCUSABLE_FROM_CODE_ONLY = -1;

export const ProductAudienceFormField = () => {
  const { control } = useFormContext<ProductFormValues>();

  return (
    <FormField
      control={control}
      name="audience"
      render={({ field, fieldState }) => (
        <div ref={field.ref} tabIndex={FOCUSABLE_FROM_CODE_ONLY} className="outline-none">
          <ProductAudienceField
            value={field.value || null}
            onChange={field.onChange}
            errorMessage={fieldState.error?.message}
          />
        </div>
      )}
    />
  );
};
