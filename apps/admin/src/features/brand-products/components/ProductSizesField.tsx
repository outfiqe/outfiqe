import { FitRangeInputs } from "@outfiqe/components";
import {
  Checkbox,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
  Input,
} from "@outfiqe/design-system";
import { findFitRangeDraftProblem } from "@outfiqe/utils";
import { type UseFieldArrayReturn, useFormContext, useWatch } from "react-hook-form";

import { PRODUCT_STOCK_MAX } from "../constants/brandProducts.constants";
import type { ProductFormValues } from "../schemas/productForm.schema";
import { listSizeChartWarnings } from "../utils/productSizes.utils";
import { SizeChartWarnings } from "./SizeChartWarnings";

type ProductSizesFieldProps = {
  sizeFields: UseFieldArrayReturn<ProductFormValues, "sizes">["fields"];
  supportsFitRanges: boolean;
};

export const ProductSizesField = ({ sizeFields, supportsFitRanges }: ProductSizesFieldProps) => {
  const {
    control,
    formState: { errors },
  } = useFormContext<ProductFormValues>();
  const sizes = useWatch({ control, name: "sizes" });
  const sizesMessage = errors.sizes?.root?.message ?? errors.sizes?.message;
  const warnings = supportsFitRanges
    ? listSizeChartWarnings(sizes.filter(({ isOffered }) => isOffered))
    : [];

  return (
    <fieldset className="space-y-2">
      <legend className="mb-1.5 text-sm font-medium text-foreground">
        {supportsFitRanges ? "Sizes, stock and size chart" : "Sizes and stock"}
      </legend>
      {supportsFitRanges && (
        <p className="text-xs text-muted-foreground">
          For each size, you can enter the height and weight it is cut for. Shoppers see this chart
          on the product page and get a size recommended from it.
        </p>
      )}
      <ul className="space-y-2">
        {sizeFields.map(({ id, label }, position) => (
          <li key={id} className="space-y-2 rounded-lg border border-border p-3">
            <div className="flex items-start gap-3">
              <FormField
                control={control}
                name={`sizes.${position}.isOffered`}
                render={({ field }) => (
                  <FormItem className="mt-0 flex min-h-11 flex-1 items-center gap-2">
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
                control={control}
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
            </div>
            {supportsFitRanges && sizes[position]?.isOffered && (
              <FormField
                control={control}
                name={`sizes.${position}.fitRange`}
                render={({ field }) => (
                  <FitRangeInputs
                    sizeLabel={label}
                    value={field.value}
                    problem={findFitRangeDraftProblem(field.value)}
                    onChange={field.onChange}
                    firstInputRef={field.ref}
                  />
                )}
              />
            )}
          </li>
        ))}
      </ul>
      {sizesMessage && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {sizesMessage}
        </p>
      )}
      <SizeChartWarnings warnings={warnings} />
    </fieldset>
  );
};
