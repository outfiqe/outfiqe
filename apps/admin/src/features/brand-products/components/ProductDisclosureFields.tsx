import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Textarea,
} from "@outfiqe/design-system";
import { useFormContext } from "react-hook-form";

import { DISCLOSURE_FIELDS, DISCLOSURE_MAX_LENGTH } from "../constants/brandProducts.constants";
import type { ProductFormValues } from "../schemas/productForm.schema";

export const ProductDisclosureFields = () => {
  const { control } = useFormContext<ProductFormValues>();

  return (
    <>
      {DISCLOSURE_FIELDS.map(({ name, label, isMultiline }) => (
        <FormField
          key={name}
          control={control}
          name={name}
          render={({ field }) => {
            const Field = isMultiline ? Textarea : Input;
            return (
              <FormItem className="mt-0 space-y-1.5">
                <FormLabel>{label}</FormLabel>
                <FormControl>
                  <Field maxLength={DISCLOSURE_MAX_LENGTH[name]} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            );
          }}
        />
      ))}
    </>
  );
};
