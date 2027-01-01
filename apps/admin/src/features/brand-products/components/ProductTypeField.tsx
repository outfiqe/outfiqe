import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Select,
} from "@outfiqe/design-system";
import { useFormContext } from "react-hook-form";

import type { AssignableProductType } from "../api/productFormOptionsSchemas";
import type { ProductFormValues } from "../schemas/productForm.schema";

type ProductTypeFieldProps = {
  productTypes: AssignableProductType[];
  savedType?: string;
  isDisabled?: boolean;
  note?: string;
  onTypeChange: (type: string) => void;
};

export const ProductTypeField = ({
  productTypes,
  savedType,
  isDisabled = false,
  note,
  onTypeChange,
}: ProductTypeFieldProps) => {
  const { control } = useFormContext<ProductFormValues>();
  const isSavedTypeListed = productTypes.some(({ slug }) => slug === savedType);

  return (
    <FormField
      control={control}
      name="type"
      render={({ field }) => (
        <FormItem className="mt-0 space-y-1.5">
          <FormLabel>Product type</FormLabel>
          <FormControl>
            <Select
              {...field}
              disabled={isDisabled}
              onChange={(event) => {
                field.onChange(event);
                onTypeChange(event.target.value);
              }}
            >
              {!savedType && <option value="">Choose a type</option>}
              {savedType && !isSavedTypeListed && <option value={savedType}>{savedType}</option>}
              {productTypes.map(({ slug, label }) => (
                <option key={slug} value={slug}>
                  {label}
                </option>
              ))}
            </Select>
          </FormControl>
          {note && <FormDescription>{note}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
};
