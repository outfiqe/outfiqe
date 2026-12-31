import { formatRupees, isPastDateInputValue } from "@outfiqe/utils";
import { z } from "zod";

import { DISCOUNT_TYPE } from "@/features/brand-products/api/brandProductsSchemas";
import { wholeNumberText } from "@/lib/formFields";

import {
  MAX_DISCOUNT_PERCENT,
  MIN_DISCOUNT_AMOUNT,
  MIN_DISCOUNT_PERCENT,
} from "../constants/brandDiscounts.constants";

const PERCENT_DIVISOR = 100;
const PAST_END_DATE_MESSAGE = "The end date can't be in the past.";

const percentOffSchema = wholeNumberText("a percentage", { max: MAX_DISCOUNT_PERCENT }).refine(
  (percentText) => Number(percentText) >= MIN_DISCOUNT_PERCENT,
  `Enter at least ${MIN_DISCOUNT_PERCENT}%.`,
);

export const maxFixedDiscountAmount = (listPrice: number): number =>
  Math.floor((listPrice * MAX_DISCOUNT_PERCENT) / PERCENT_DIVISOR);

const amountOffSchemaFor = (listPrice: number) =>
  wholeNumberText("an amount", { max: maxFixedDiscountAmount(listPrice) }).refine(
    (amountText) => Number(amountText) >= MIN_DISCOUNT_AMOUNT,
    `Enter at least ${formatRupees(MIN_DISCOUNT_AMOUNT)}.`,
  );

export const createDiscountFormSchema = (listPrice: number) =>
  z
    .object({
      discountType: z.enum(DISCOUNT_TYPE),
      percentOff: z.string().trim(),
      amountOff: z.string().trim(),
      endsOn: z.string(),
    })
    .superRefine((values, context) => {
      const isPercent = values.discountType === DISCOUNT_TYPE.PERCENT;
      const amountField = isPercent ? "percentOff" : "amountOff";
      const amountCheck = (isPercent ? percentOffSchema : amountOffSchemaFor(listPrice)).safeParse(
        values[amountField],
      );
      if (!amountCheck.success) {
        amountCheck.error.issues.forEach(({ message }) =>
          context.addIssue({ code: "custom", message, path: [amountField] }),
        );
      }
      if (isPastDateInputValue(values.endsOn)) {
        context.addIssue({ code: "custom", message: PAST_END_DATE_MESSAGE, path: ["endsOn"] });
      }
    });

export type DiscountFormValues = z.infer<ReturnType<typeof createDiscountFormSchema>>;
