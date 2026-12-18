import { zodResolver } from "@hookform/resolvers/zod";
import {
  Button,
  DateInput,
  Form,
  FormBanner,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Modal,
  Select,
} from "@outfiqe/design-system";
import { toDateInputValue } from "@outfiqe/utils";
import { useId } from "react";
import { useForm, useWatch } from "react-hook-form";

import {
  type BrandProduct,
  DISCOUNT_TYPE,
} from "@/features/brand-products/api/brandProductsSchemas";
import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";
import { formatRupees } from "@/features/crm/utils/format.utils";
import { FORM_VALIDATION_MODE } from "@/lib/formValidation";

import { DISCOUNT_TYPE_LABEL, MAX_DISCOUNT_PERCENT } from "../constants/brandDiscounts.constants";
import { useSaveDiscount } from "../hooks/useDiscountMutations";
import { createDiscountFormSchema, type DiscountFormValues } from "../schemas/discountForm.schema";
import { calculateSalePrice, toDiscountFormValues } from "../utils/discount.utils";

type DiscountFormModalProps = {
  product: BrandProduct;
  onClose: () => void;
};

export const DiscountFormModal = ({ product, onClose }: DiscountFormModalProps) => {
  const { name, price, activeDiscount } = product;
  const formId = useId();
  const saveDiscount = useSaveDiscount(product);
  const form = useForm<DiscountFormValues>({
    resolver: zodResolver(createDiscountFormSchema(price)),
    defaultValues: toDiscountFormValues(activeDiscount),
    mode: FORM_VALIDATION_MODE,
  });
  const watchedValues = useWatch({ control: form.control });
  const salePrice = calculateSalePrice(price, watchedValues);
  const isPercent = watchedValues.discountType === DISCOUNT_TYPE.PERCENT;

  const submitDiscount = form.handleSubmit((values) =>
    saveDiscount.mutate(values, { onSuccess: onClose }),
  );

  return (
    <Modal
      open
      onClose={onClose}
      title={activeDiscount ? "Edit sale price" : "Start a sale"}
      description={`${name} · List price ${formatRupees(price)}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} isLoading={saveDiscount.isPending}>
            {activeDiscount ? "Save changes" : "Start sale"}
          </Button>
        </div>
      }
    >
      <Form {...form}>
        <form id={formId} onSubmit={submitDiscount} noValidate className="space-y-4">
          {saveDiscount.isError && (
            <FormBanner>{getBrandActionErrorMessage(saveDiscount.error)}</FormBanner>
          )}

          <FormField
            control={form.control}
            name="discountType"
            render={({ field }) => (
              <FormItem className="mt-0 space-y-1.5">
                <FormLabel>Discount type</FormLabel>
                <FormControl>
                  <Select {...field}>
                    {Object.values(DISCOUNT_TYPE).map((discountType) => (
                      <option key={discountType} value={discountType}>
                        {DISCOUNT_TYPE_LABEL[discountType]}
                      </option>
                    ))}
                  </Select>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {isPercent ? (
            <FormField
              control={form.control}
              name="percentOff"
              render={({ field }) => (
                <FormItem className="mt-0 space-y-1.5">
                  <FormLabel>Percent off</FormLabel>
                  <FormControl>
                    <Input inputMode="numeric" autoComplete="off" {...field} />
                  </FormControl>
                  <p className="text-xs text-muted-foreground">
                    Up to {MAX_DISCOUNT_PERCENT}% of the list price.
                  </p>
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : (
            <FormField
              control={form.control}
              name="amountOff"
              render={({ field }) => (
                <FormItem className="mt-0 space-y-1.5">
                  <FormLabel>Amount off (Rs.)</FormLabel>
                  <FormControl>
                    <Input inputMode="numeric" autoComplete="off" {...field} />
                  </FormControl>
                  <p className="text-xs text-muted-foreground">
                    Up to {MAX_DISCOUNT_PERCENT}% of the list price.
                  </p>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}

          {salePrice !== null && (
            <p className="text-sm text-foreground">Shoppers pay {formatRupees(salePrice)}.</p>
          )}

          <FormField
            control={form.control}
            name="endsOn"
            render={({ field }) => (
              <FormItem className="mt-0 space-y-1.5">
                <FormLabel>Ends on (optional)</FormLabel>
                <FormControl>
                  <DateInput min={toDateInputValue()} {...field} />
                </FormControl>
                <p className="text-xs text-muted-foreground">
                  Leave blank to run until you remove it.
                </p>
                <FormMessage />
              </FormItem>
            )}
          />
        </form>
      </Form>
    </Modal>
  );
};
