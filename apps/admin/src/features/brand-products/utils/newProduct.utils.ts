import type { SizeStandard } from "@/features/brand-size-standards/api/sizeStandardsSchemas";

import type { ProductCreateInput, ProductImage } from "../api/brandProductsSchemas";
import { DISCLOSURE_FIELDS } from "../constants/brandProducts.constants";
import type { NewProductFormValues, NewProductSizeValues } from "../schemas/newProductForm.schema";

const EMPTY_TEXT = "";
const NO_STOCK_YET = "0";

export const toNewProductFormValues = (): NewProductFormValues => ({
  name: EMPTY_TEXT,
  price: EMPTY_TEXT,
  type: EMPTY_TEXT,
  categories: [],
  sizeStandardId: EMPTY_TEXT,
  sizes: [],
  description: EMPTY_TEXT,
  material: EMPTY_TEXT,
  countryOfOrigin: EMPTY_TEXT,
  careInstructions: EMPTY_TEXT,
  warrantyTerms: EMPTY_TEXT,
  manufacturerName: EMPTY_TEXT,
});

export const toSizeRows = (sizeStandard: SizeStandard | undefined): NewProductSizeValues[] =>
  (sizeStandard?.labels ?? []).map(({ id, label }) => ({
    standardLabelId: id,
    label,
    isOffered: true,
    stock: NO_STOCK_YET,
  }));

type BuildCreateOptions = {
  values: NewProductFormValues;
  images: ProductImage[];
};

export const buildProductCreate = ({ values, images }: BuildCreateOptions): ProductCreateInput => {
  const creation: ProductCreateInput = {
    name: values.name,
    price: Number(values.price),
    type: values.type,
    categories: values.categories,
    sizeStandardId: values.sizeStandardId,
    sizes: values.sizes
      .filter(({ isOffered }) => isOffered)
      .map(({ standardLabelId, stock }) => ({ standardLabelId, stock: Number(stock) })),
  };

  DISCLOSURE_FIELDS.forEach(({ name }) => {
    if (values[name] !== EMPTY_TEXT) creation[name] = values[name];
  });

  if (images.length > 0) {
    creation.imageUrls = images.map(({ url }) => url);
    creation.imageAssetIds = images.map(({ assetId }) => assetId);
  }

  return creation;
};
