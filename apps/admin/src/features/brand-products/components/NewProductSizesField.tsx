import {
  Checkbox,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
  Input,
} from "@outfiqe/design-system";
import { type UseFieldArrayReturn, type UseFormReturn, useWatch } from "react-hook-form";

import { PRODUCT_STOCK_MAX } from "../constants/brandProducts.constants";
import type { NewProductFormValues } from "../schemas/newProductForm.schema";

type NewProductSizesFieldProps = {
  form: UseFormReturn<NewProductFormValues>;
  sizeFields: UseFieldArrayReturn<NewProductFormValues, "sizes">["fields"];
};

export const NewProductSizesField = ({ form, sizeFields }: NewProductSizesFieldProps) => {
  const sizes = useWatch({ control: form.control, name: "sizes" });
  const sizesError = form.formState.errors.sizes;
  const sizesMessage = sizesError?.root?.message ?? sizesError?.message;

  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-foreground">Sizes and stock</legend>
      <ul className="space-y-2">
        {sizeFields.map(({ id, label }, position) => (
          <li key={id} className="flex items-start gap-3">
            <FormField
              control={form.control}
              name={`sizes.${position}.isOffered`}
              render={({ field }) => (
                <FormItem className="mt-0 flex min-h-11 flex-1 items-center gap-2 space-y-0">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onChange={(event) => field.onChange(event.target.checked)}
                      aria-label={`Offer size ${label}`}
                    />
                  </FormControl>
                  <span className="text-sm font-medium text-foreground">{label}</span>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name={`sizes.${position}.stock`}
              render={({ field }) => (
                <FormItem className="mt-0 w-32 space-y-1.5">
                  <FormControl>
                    <Input
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={String(PRODUCT_STOCK_MAX).length}
                      aria-label={`Stock for size ${label}`}
                      {...field}
                      disabled={!sizes[position]?.isOffered}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </li>
        ))}
      </ul>
      {sizesMessage && (
        <p role="alert" className="mt-2 text-xs font-medium text-destructive">
          {sizesMessage}
        </p>
      )}
    </fieldset>
  );
};
