import {
  findFitRangeDraftProblem,
  PRODUCT_AUDIENCE_VALUES,
  THRIFT_CONDITION_VALUES,
} from "@outfiqe/utils";
import { z } from "zod";

import { wholeNumberText } from "@/lib/formFields";

import {
  DISCLOSURE_MAX_LENGTH,
  PRODUCT_NAME_MAX_LENGTH,
  PRODUCT_NAME_MIN_LENGTH,
  PRODUCT_PRICE_MAX,
  PRODUCT_PRICE_MIN,
  PRODUCT_STOCK_MAX,
  THRIFT_CONDITION_NOTES_MAX_LENGTH,
  THRIFT_CONDITION_NOTES_MIN_LENGTH,
} from "../constants/brandProducts.constants";

const TOO_LONG_MESSAGE = "This is too long";

const disclosureText = (maxLength: number) => z.string().trim().max(maxLength, TOO_LONG_MESSAGE);

const stockText = wholeNumberText("the stock", { max: PRODUCT_STOCK_MAX });

const productSizeRowSchema = z.object({
  standardLabelId: z.string(),
  label: z.string(),
  isOffered: z.boolean(),
  stock: z.string().trim(),
  fitRange: z.object({
    minHeightCm: z.string(),
    maxHeightCm: z.string(),
    minWeightKg: z.string(),
    maxWeightKg: z.string(),
  }),
});

const productFieldsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(PRODUCT_NAME_MIN_LENGTH, "Enter a product name")
    .max(PRODUCT_NAME_MAX_LENGTH, TOO_LONG_MESSAGE),
  price: wholeNumberText("a price", { max: PRODUCT_PRICE_MAX }).refine(
    (priceText) => Number(priceText) >= PRODUCT_PRICE_MIN,
    `Enter a price of at least ${PRODUCT_PRICE_MIN}.`,
  ),
  type: z.string().min(1, "Choose a product type"),
  audience: z.union([z.enum(PRODUCT_AUDIENCE_VALUES), z.literal("")]),
  categories: z.array(z.string()).min(1, "Choose at least one category"),
  lowStock: z.boolean(),
  isThrift: z.boolean(),
  thriftConditionRating: z.union([z.enum(THRIFT_CONDITION_VALUES), z.literal("")]),
  thriftConditionNotes: z.string().trim().max(THRIFT_CONDITION_NOTES_MAX_LENGTH, TOO_LONG_MESSAGE),
  isStretchable: z.boolean().nullable(),
  sizeStandardId: z.string(),
  sizes: z.array(productSizeRowSchema),
  description: disclosureText(DISCLOSURE_MAX_LENGTH.description),
  material: disclosureText(DISCLOSURE_MAX_LENGTH.material),
  countryOfOrigin: disclosureText(DISCLOSURE_MAX_LENGTH.countryOfOrigin),
  careInstructions: disclosureText(DISCLOSURE_MAX_LENGTH.careInstructions),
  warrantyTerms: disclosureText(DISCLOSURE_MAX_LENGTH.warrantyTerms),
  manufacturerName: disclosureText(DISCLOSURE_MAX_LENGTH.manufacturerName),
});

export type ProductFormValues = z.infer<typeof productFieldsSchema>;
export type ProductSizeRowValues = ProductFormValues["sizes"][number];

type ProductFormRules = {
  savedType: string | null;
  fitTypeSlugs: ReadonlySet<string>;
};

export const buildProductFormSchema = ({ savedType, fitTypeSlugs }: ProductFormRules) =>
  productFieldsSchema.superRefine((values, context) => {
    const reject = (path: (string | number)[], message: string) =>
      context.addIssue({ code: "custom", message, path });

    const isNewProduct = savedType === null;
    if (isNewProduct && values.audience === "") reject(["audience"], "Choose who it's for");

    if (values.isThrift) {
      if (values.thriftConditionRating === "") {
        reject(["thriftConditionRating"], "Choose a condition");
      }
      if (values.thriftConditionNotes.length < THRIFT_CONDITION_NOTES_MIN_LENGTH) {
        reject(
          ["thriftConditionNotes"],
          `Describe the condition in at least ${THRIFT_CONDITION_NOTES_MIN_LENGTH} characters`,
        );
      }
    }

    if (values.type === savedType) return;
    if (values.sizeStandardId === "") reject(["sizeStandardId"], "Choose a size standard");
    if (values.sizes.length > 0 && !values.sizes.some(({ isOffered }) => isOffered)) {
      reject(["sizes"], "Offer at least one size");
    }
    values.sizes.forEach(({ isOffered, stock, fitRange }, position) => {
      if (!isOffered) return;
      const stockCheck = stockText.safeParse(stock);
      if (!stockCheck.success) {
        reject(
          ["sizes", position, "stock"],
          stockCheck.error.issues[0]?.message ?? "Enter the stock",
        );
      }
      const fitRangeProblem = fitTypeSlugs.has(values.type)
        ? findFitRangeDraftProblem(fitRange)
        : null;
      if (fitRangeProblem) reject(["sizes", position, "fitRange"], fitRangeProblem);
    });
  });
