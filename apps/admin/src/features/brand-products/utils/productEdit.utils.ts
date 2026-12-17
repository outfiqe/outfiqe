import type {
  BrandProduct,
  BrandProductSize,
  ProductImage,
  ProductUpdateInput,
  StockAdjustment,
} from "../api/brandProductsSchemas";
import { DISCLOSURE_FIELDS } from "../constants/brandProducts.constants";
import type { ProductEditFormValues } from "../schemas/productEditForm.schema";

export const toProductEditFormValues = (product: BrandProduct): ProductEditFormValues => ({
  name: product.name,
  price: String(product.price),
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

type BuildUpdateOptions = {
  product: BrandProduct;
  values: ProductEditFormValues;
  images: ProductImage[];
  canChangePrice: boolean;
};

export const buildProductUpdate = ({
  product,
  values,
  images,
  canChangePrice,
}: BuildUpdateOptions): ProductUpdateInput => {
  const update: ProductUpdateInput = {};

  if (values.name !== product.name) update.name = values.name;
  const editedPrice = Number(values.price);
  if (canChangePrice && editedPrice !== product.price) update.price = editedPrice;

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
