import {
  Checkbox,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Select,
  Textarea,
} from "@outfiqe/design-system";
import { THRIFT_CONDITION_LABEL, THRIFT_CONDITION_VALUES } from "@outfiqe/utils";
import { useFormContext, useWatch } from "react-hook-form";

import { THRIFT_CONDITION_NOTES_MAX_LENGTH } from "../constants/brandProducts.constants";
import type { ProductFormValues } from "../schemas/productForm.schema";

export const ThriftListingFields = () => {
  const { control } = useFormContext<ProductFormValues>();
  const isThrift = useWatch({ control, name: "isThrift" });

  return (
    <div className="space-y-3">
      <FormField
        control={control}
        name="isThrift"
        render={({ field }) => (
          <FormItem className="mt-0 flex min-h-11 items-center gap-2">
            <FormControl>
              <Checkbox
                checked={field.value}
                onChange={(event) => field.onChange(event.target.checked)}
              />
            </FormControl>
            <FormLabel className="mb-0">This is a secondhand / thrifted piece</FormLabel>
          </FormItem>
        )}
      />

      {isThrift && (
        <div className="space-y-3 rounded-lg border border-border p-3">
          <FormField
            control={control}
            name="thriftConditionRating"
            render={({ field }) => (
              <FormItem className="mt-0 space-y-1.5">
                <FormLabel>Condition</FormLabel>
                <FormControl>
                  <Select {...field}>
                    <option value="" disabled>
                      Choose a condition
                    </option>
                    {THRIFT_CONDITION_VALUES.map((condition) => (
                      <option key={condition} value={condition}>
                        {THRIFT_CONDITION_LABEL[condition]}
                      </option>
                    ))}
                  </Select>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={control}
            name="thriftConditionNotes"
            render={({ field }) => (
              <FormItem className="mt-0 space-y-1.5">
                <FormLabel>Condition notes</FormLabel>
                <FormControl>
                  <Textarea
                    maxLength={THRIFT_CONDITION_NOTES_MAX_LENGTH}
                    placeholder="Small mark on the left cuff, otherwise excellent."
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      )}
    </div>
  );
};
