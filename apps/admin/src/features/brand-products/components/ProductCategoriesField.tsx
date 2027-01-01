import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  MultiSelect,
} from "@outfiqe/design-system";
import { useFormContext } from "react-hook-form";

import type { ProductCategory } from "../api/productFormOptionsSchemas";
import type { ProductFormValues } from "../schemas/productForm.schema";

type ProductCategoriesFieldProps = {
  categories: ProductCategory[];
};

export const ProductCategoriesField = ({ categories }: ProductCategoriesFieldProps) => {
  const { control } = useFormContext<ProductFormValues>();

  return (
    <FormField
      control={control}
      name="categories"
      render={({ field }) => (
        <FormItem className="mt-0 space-y-1.5">
          <FormLabel>Categories</FormLabel>
          <FormControl>
            <MultiSelect
              options={categories.map(({ slug, name }) => ({ value: slug, label: name }))}
              value={field.value}
              onChange={field.onChange}
              placeholder="Add a category…"
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
};
