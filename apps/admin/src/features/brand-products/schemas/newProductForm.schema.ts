import { z } from "zod";

import { wholeNumberText } from "@/lib/formFields";

import { PRODUCT_STOCK_MAX } from "../constants/brandProducts.constants";
import { productEditFormSchema } from "./productEditForm.schema";

const stockText = wholeNumberText("the stock", { max: PRODUCT_STOCK_MAX });

const newProductSizeSchema = z.object({
  standardLabelId: z.string(),
  label: z.string(),
  isOffered: z.boolean(),
  stock: z.string().trim(),
});

export const newProductFormSchema = productEditFormSchema
  .extend({
    type: z.string().min(1, "Choose a product type"),
    categories: z.array(z.string()).min(1, "Choose at least one category"),
    sizeStandardId: z.string().min(1, "Choose a size standard"),
    sizes: z.array(newProductSizeSchema),
  })
  .superRefine(({ sizes }, context) => {
    if (sizes.length > 0 && !sizes.some(({ isOffered }) => isOffered)) {
      context.addIssue({ code: "custom", message: "Offer at least one size", path: ["sizes"] });
    }
    sizes.forEach(({ isOffered, stock }, position) => {
      if (!isOffered) return;
      const stockCheck = stockText.safeParse(stock);
      if (!stockCheck.success) {
        context.addIssue({
          code: "custom",
          message: stockCheck.error.issues[0]?.message ?? "Enter the stock",
          path: ["sizes", position, "stock"],
        });
      }
    });
  });

export type NewProductFormValues = z.infer<typeof newProductFormSchema>;
export type NewProductSizeValues = NewProductFormValues["sizes"][number];
