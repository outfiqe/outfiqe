import { z } from "zod";

import { wholeNumberText } from "@/lib/formFields";

import {
  DISCLOSURE_MAX_LENGTH,
  PRODUCT_NAME_MAX_LENGTH,
  PRODUCT_NAME_MIN_LENGTH,
  PRODUCT_PRICE_MAX,
  PRODUCT_PRICE_MIN,
} from "../constants/brandProducts.constants";

const TOO_LONG_MESSAGE = "This is too long";

const disclosureText = (maxLength: number) => z.string().trim().max(maxLength, TOO_LONG_MESSAGE);

export const productEditFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(PRODUCT_NAME_MIN_LENGTH, "Enter a product name")
    .max(PRODUCT_NAME_MAX_LENGTH, TOO_LONG_MESSAGE),
  price: wholeNumberText("a price", { max: PRODUCT_PRICE_MAX }).refine(
    (priceText) => Number(priceText) >= PRODUCT_PRICE_MIN,
    `Enter a price of at least ${PRODUCT_PRICE_MIN}.`,
  ),
  description: disclosureText(DISCLOSURE_MAX_LENGTH.description),
  material: disclosureText(DISCLOSURE_MAX_LENGTH.material),
  countryOfOrigin: disclosureText(DISCLOSURE_MAX_LENGTH.countryOfOrigin),
  careInstructions: disclosureText(DISCLOSURE_MAX_LENGTH.careInstructions),
  warrantyTerms: disclosureText(DISCLOSURE_MAX_LENGTH.warrantyTerms),
  manufacturerName: disclosureText(DISCLOSURE_MAX_LENGTH.manufacturerName),
});

export type ProductEditFormValues = z.infer<typeof productEditFormSchema>;
