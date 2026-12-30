import type { ProductCreateInput, ProductImage } from "../api/brandProductsSchemas";
import { DISCLOSURE_FIELDS } from "../constants/brandProducts.constants";
import type { ProductFormValues } from "../schemas/productForm.schema";
import { toSizeInputs } from "./productSizes.utils";

const EMPTY_TEXT = "";

export const toNewProductFormValues = (): ProductFormValues => ({
  name: EMPTY_TEXT,
  price: EMPTY_TEXT,
  type: EMPTY_TEXT,
  audience: EMPTY_TEXT,
  categories: [],
  lowStock: false,
  isThrift: false,
  thriftConditionRating: EMPTY_TEXT,
  thriftConditionNotes: EMPTY_TEXT,
  isStretchable: null,
  sizeStandardId: EMPTY_TEXT,
  sizes: [],
  description: EMPTY_TEXT,
  material: EMPTY_TEXT,
  countryOfOrigin: EMPTY_TEXT,
  careInstructions: EMPTY_TEXT,
  warrantyTerms: EMPTY_TEXT,
  manufacturerName: EMPTY_TEXT,
});

type BuildCreateOptions = {
  values: ProductFormValues;
  images: ProductImage[];
  supportsFitRanges: boolean;
};

export const buildProductCreate = ({
  values,
  images,
  supportsFitRanges,
}: BuildCreateOptions): ProductCreateInput => {
  const creation: ProductCreateInput = {
    name: values.name,
    price: Number(values.price),
    type: values.type,
    categories: values.categories,
    sizeStandardId: values.sizeStandardId,
    sizes: toSizeInputs(values.sizes, supportsFitRanges),
  };

  if (values.audience !== EMPTY_TEXT) creation.audience = values.audience;
  if (values.lowStock) creation.lowStock = true;
  if (supportsFitRanges && values.isStretchable !== null) {
    creation.isStretchable = values.isStretchable;
  }
  if (values.isThrift && values.thriftConditionRating !== EMPTY_TEXT) {
    creation.isThrift = true;
    creation.thriftConditionRating = values.thriftConditionRating;
    creation.thriftConditionNotes = values.thriftConditionNotes;
  }

  DISCLOSURE_FIELDS.forEach(({ name }) => {
    if (values[name] !== EMPTY_TEXT) creation[name] = values[name];
  });

  if (images.length > 0) {
    creation.imageUrls = images.map(({ url }) => url);
    creation.imageAssetIds = images.map(({ assetId }) => assetId);
  }

  return creation;
};
