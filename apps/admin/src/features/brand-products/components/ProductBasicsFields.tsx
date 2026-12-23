import {
  Checkbox,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
} from "@outfiqe/design-system";
import { useFormContext } from "react-hook-form";

import { PRODUCT_PRICE_LOCKED_MESSAGE } from "../constants/brandProducts.constants";
import type { ProductFormValues } from "../schemas/productForm.schema";

type ProductBasicsFieldsProps = {
  canChangePrice?: boolean;
};

export const ProductBasicsFields = ({ canChangePrice = true }: ProductBasicsFieldsProps) => {
  const { control } = useFormContext<ProductFormValues>();

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField
          control={control}
          name="name"
          render={({ field }) => (
            <FormItem className="mt-0 space-y-1.5">
              <FormLabel>Name</FormLabel>
              <FormControl>
                <Input autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name="price"
          render={({ field }) => (
            <FormItem className="mt-0 space-y-1.5">
              <FormLabel>Price (Rs.)</FormLabel>
              <FormControl>
                <Input
                  inputMode="numeric"
                  autoComplete="off"
                  readOnly={!canChangePrice}
                  {...field}
                />
              </FormControl>
              {!canChangePrice && <FormDescription>{PRODUCT_PRICE_LOCKED_MESSAGE}</FormDescription>}
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <FormField
        control={control}
        name="lowStock"
        render={({ field }) => (
          <FormItem className="mt-0 flex min-h-11 items-center gap-2 pt-2">
            <FormControl>
              <Checkbox
                checked={field.value}
                onChange={(event) => field.onChange(event.target.checked)}
              />
            </FormControl>
            <FormLabel className="mb-0">Mark as low stock</FormLabel>
          </FormItem>
        )}
      />
    </div>
  );
};
