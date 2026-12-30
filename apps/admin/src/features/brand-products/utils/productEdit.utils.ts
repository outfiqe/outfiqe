import type {
  BrandProduct,
  BrandProductSize,
  ProductImage,
  ProductUpdateInput,
  StockAdjustment,
} from "../api/brandProductsSchemas";
import { DISCLOSURE_FIELDS } from "../constants/brandProducts.constants";
import type { ProductFormValues } from "../schemas/productForm.schema";
import { toSizeInputs } from "./productSizes.utils";

export const toProductEditFormValues = (product: BrandProduct): ProductFormValues => ({
  name: product.name,
  price: String(product.price),
  type: product.type,
  audience: product.audience ?? "",
  categories: product.categorySlugs,
  lowStock: product.lowStock,
  isThrift: product.isThrift,
  thriftConditionRating: product.thriftConditionRating ?? "",
  thriftConditionNotes: product.thriftConditionNotes ?? "",
  isStretchable: product.isStretchable,
  sizeStandardId: "",
  sizes: [],
  description: product.description ?? "",
  material: product.material ?? "",
  countryOfOrigin: product.countryOfOrigin ?? "",
  careInstructions: product.careInstructions ?? "",
  warrantyTerms: product.warrantyTerms ?? "",
  manufacturerName: product.manufacturerName ?? "",
});

export const toSavedProductImages = (product: BrandProduct): ProductImage[] =>
  product.imageUrls.map((url) => ({ url, assetId: null }));

export const haveImagesChanged = (saved: ProductImage[], edited: ProductImage[]): boolean =>
  saved.length !== edited.length ||
  saved.some(({ url }, position) => url !== edited[position]?.url);

const haveSameMembers = (saved: string[], edited: string[]): boolean =>
  saved.length === edited.length && saved.every((member) => edited.includes(member));

const toThriftChanges = (
  product: BrandProduct,
  { isThrift, thriftConditionRating, thriftConditionNotes }: ProductFormValues,
): ProductUpdateInput => {
  const hasToggled = isThrift !== product.isThrift;
  const changes: ProductUpdateInput = hasToggled ? { isThrift } : {};
  if (!isThrift || thriftConditionRating === "") return changes;

  if (hasToggled || thriftConditionRating !== product.thriftConditionRating) {
    changes.thriftConditionRating = thriftConditionRating;
  }
  if (hasToggled || thriftConditionNotes !== product.thriftConditionNotes) {
    changes.thriftConditionNotes = thriftConditionNotes;
  }
  return changes;
};

const toTypeChanges = (
  product: BrandProduct,
  { type, sizeStandardId, sizes, isStretchable }: ProductFormValues,
  supportsFitRanges: boolean,
): ProductUpdateInput => {
  if (type === product.type) return {};

  const changes: ProductUpdateInput = {
    type,
    sizeStandardId,
    sizes: toSizeInputs(sizes, supportsFitRanges),
  };
  if (supportsFitRanges && isStretchable !== product.isStretchable) {
    changes.isStretchable = isStretchable;
  }
  return changes;
};

type BuildUpdateOptions = {
  product: BrandProduct;
  values: ProductFormValues;
  images: ProductImage[];
  canChangePrice: boolean;
  canChangeType: boolean;
  supportsFitRanges: boolean;
};

export const buildProductUpdate = ({
  product,
  values,
  images,
  canChangePrice,
  canChangeType,
  supportsFitRanges,
}: BuildUpdateOptions): ProductUpdateInput => {
  const update: ProductUpdateInput = {
    ...(canChangeType ? toTypeChanges(product, values, supportsFitRanges) : {}),
    ...toThriftChanges(product, values),
  };

  if (values.name !== product.name) update.name = values.name;
  const editedPrice = Number(values.price);
  if (canChangePrice && editedPrice !== product.price) update.price = editedPrice;
  if (!haveSameMembers(product.categorySlugs, values.categories)) {
    update.categories = values.categories;
  }
  if (values.audience !== "" && values.audience !== product.audience) {
    update.audience = values.audience;
  }
  if (values.lowStock !== product.lowStock) update.lowStock = values.lowStock;

  const savedValues = toProductEditFormValues(product);
  DISCLOSURE_FIELDS.forEach(({ name }) => {
    if (values[name] !== savedValues[name]) update[name] = values[name];
  });

  if (haveImagesChanged(toSavedProductImages(product), images)) {
    update.imageUrls = images.map(({ url }) => url);
    update.imageAssetIds = images.map(({ assetId }) => assetId);
  }

  return update;
};

export const buildStockAdjustments = (
  sizes: BrandProductSize[],
  editedStockBySizeId: Record<string, number>,
): StockAdjustment[] =>
  sizes
    .map(({ id, stock }) => ({ sizeId: id, delta: (editedStockBySizeId[id] ?? stock) - stock }))
    .filter(({ delta }) => delta !== 0);

export const countTotalStock = (sizes: BrandProductSize[]): number =>
  sizes.reduce((total, { stock }) => total + stock, 0);
