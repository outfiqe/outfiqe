import type { ProductDisclosureFields, ResponsiveImage, SellerDisclosure } from "@outfiqe/types";
import type { FitRange, FitSizeMatch, ProductAudience } from "@outfiqe/utils";

import type {
  DiscountType,
  InventoryMovementKind,
  InventoryMovementSource,
  ProductStatus,
  ThriftCondition,
} from "#generated/prisma/enums.js";
import type { ImageAssetForResponsiveImage } from "#lib/responsive-image.utils.js";
import type { TrackedValue } from "#modules/brand-activity/brand-activity.types.js";

import type {
  DISCOUNT_ACTIVITY_FIELDS,
  PRODUCT_ACTIVITY_SCALAR_FIELDS,
} from "./product.constants.js";

export type ProductTypeSummary = { slug: string; label: string };

export type ProductFirstImageAsset = { imageAsset?: ImageAssetForResponsiveImage | null };

export type ProductRatingSummary = {
  avgRating: number | null;
  reviewCount: number;
  rating1Count: number;
  rating2Count: number;
  rating3Count: number;
  rating4Count: number;
  rating5Count: number;
};

export type ProductRecord = {
  id: string;
  brandId: string;
  name: string;
  price: number;
  productTypeId: string;
  imageUrl: string | null;
  lowStock: boolean;
  status: ProductStatus;
  reviewedAt: Date | null;
  reviewedById: string | null;
  wornByCount: number;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  audience: ProductAudience | null;
  isThrift: boolean;
  thriftConditionRating: ThriftCondition | null;
  thriftConditionNotes: string | null;
  isStretchable: boolean | null;
  sizeStandardId: string | null;
} & ProductDisclosureFields &
  ProductRatingSummary;

export type ProductSizeRecord = {
  id: string;
  label: string;
  inStock: boolean;
  fitRange: FitRange | null;
};

export type SeenOnCreator = {
  creatorId: string;
  name: string;
  handle: string;
  heightCm: number | null;
  sizeWorn: string | null;
  lookId: string;
  lookImageUrl: string;
};

export type ProductDiscountRecord = {
  id: string;
  discountType: DiscountType;
  percentBasisPoints: number | null;
  fixedAmount: number | null;
  startsAt: Date;
  endsAt: Date | null;
  isActive: boolean;
};

export type ProductDiscountView = {
  id: string;
  discountType: DiscountType;
  percentBasisPoints: number | null;
  fixedAmount: number | null;
  startsAt: string;
  endsAt: string | null;
};

export type SetProductDiscountInput = {
  discountType: DiscountType;
  percentBasisPoints: number | null;
  fixedAmount: number | null;
  startsAt: Date;
  endsAt: Date | null;
  createdById: string;
};

export type UpdateProductDiscountInput = {
  discountType?: DiscountType;
  percentBasisPoints?: number | null;
  fixedAmount?: number | null;
  startsAt?: Date;
  endsAt?: Date | null;
};

export type ProductWithBrand = ProductRecord & {
  brand: { name: string };
  categories: { slug: string; name: string }[];
  productType: ProductTypeSummary;
  discounts?: ProductDiscountRecord[];
};

export type ProductWithStock = ProductWithBrand & { totalStock: number };

export type BrandProductSize = { id: string; label: string; stock: number };

export type BrandProductSizeWithFit = BrandProductSize & { fitRange: FitRange | null };

export type StockLine = { sizeId: string; qty: number };

export type StockMovement = {
  kind: InventoryMovementKind;
  sourceType: InventoryMovementSource;
  sourceId: string;
};

export type SizeStockDelta = { sizeId: string; delta: number };

export type InventoryLedgerEntryInput = StockMovement & SizeStockDelta;

export type StockLedgerMismatch = { sizeId: string; stock: number; ledgerTotal: number };

export type InventoryReconciliationSummary = {
  mismatchedSizeCount: number;
  adoptedUntrackedSizeCount: number;
};

export type ProductWithStockAndSizes = ProductWithStock & { sizes: BrandProductSizeWithFit[] };

export type ProductWithStockSizesAndImages = ProductWithStockAndSizes & {
  images: { url: string }[];
};

export type ProductSalesStats = { creatorBuyerCount: number; unitsSold: number };

export type ProductWithStockSalesAndSizes = ProductWithStockAndSizes & ProductSalesStats;

export type FittingPublicProduct = PublicProduct & { recommendedSize: FitSizeMatch | null };

export type FittingProductPage = {
  products: FittingPublicProduct[];
  nextCursor: string | null;
  total: number;
};

export type ProductWithOptionalStock = ProductWithBrand &
  Partial<ProductSalesStats> & { totalStock?: number; images?: ProductFirstImageAsset[] };

export type ProductForReview = Omit<ProductWithStock, "productType"> & {
  productType: ProductTypeSummary & { supportsFitRanges: boolean };
  sizes: BrandProductSizeWithFit[];
};

export type ProductReviewSummary = Omit<ProductForReview, "categories"> & { categories: string[] };

export type ProductAudienceRow = { id: string; audience: ProductAudience | null };

export type ProductAudienceUpdateResult = { updatedCount: number };

export type ProductAudienceSummary = { unlabelledCount: number };

export type StaffAudienceUpdate = { product: ProductReviewSummary; hasChanged: boolean };

export type ProductReviewPage = {
  products: ProductReviewSummary[];
  nextCursor: string | null;
};

export type ProductBrandSummary = {
  id: string;
  name: string;
  price: number;
  effectivePrice: number;
  activeDiscount: ProductDiscountView | null;
  type: string;
  categories: string[];
  categorySlugs: string[];
  imageUrl: string | null;
  imageUrls: string[];
  lowStock: boolean;
  status: ProductStatus;
  createdAt: Date;
  audience: ProductAudience | null;
  sizes: BrandProductSizeWithFit[];
  sizeStandardId: string | null;
  isStretchable: boolean | null;
  isThrift: boolean;
  thriftConditionRating: ThriftCondition | null;
  thriftConditionNotes: string | null;
  isSoldOut: boolean;
} & ProductDisclosureFields;

export type ProductBrandSummaryPage = {
  products: ProductBrandSummary[];
  nextCursor: string | null;
};

export type CreateProductSizeInput = {
  label: string;
  stock: number;
  sortOrder: number;
  fitRange: FitRange | null;
};

export type CreateProductInput = {
  brandId: string;
  name: string;
  price: number;
  productTypeId: string;
  categoryIds: string[];
  imageUrls?: string[];
  imageAssetIds?: (string | null)[];
  lowStock?: boolean;
  sizes: CreateProductSizeInput[];
  sizeStandardId?: string;
  isStretchable?: boolean | null;
  audience: ProductAudience;
  isThrift?: boolean;
  thriftConditionRating?: ThriftCondition;
  thriftConditionNotes?: string;
} & Partial<ProductDisclosureFields>;

type ClearableThriftConditionFields = {
  thriftConditionRating?: ThriftCondition | null;
  thriftConditionNotes?: string | null;
};

export type UpdateProductInput = Partial<
  Omit<CreateProductInput, "brandId" | "thriftConditionRating" | "thriftConditionNotes">
> &
  ClearableThriftConditionFields;

export type PublicProduct = {
  id: string;
  brand: string;
  name: string;
  price: number;
  effectivePrice: number;
  discountPercent: number | null;
  type: string;
  categorySlugs: string[];
  imageUrl: string | null;
  image: ResponsiveImage | null;
  audience: ProductAudience | null;
  lowStock: boolean;
  isNew: boolean;
  isSaved: boolean;
  isThrift: boolean;
  thriftConditionRating: ThriftCondition | null;
  thriftConditionNotes: string | null;
  isSoldOut: boolean;
  creatorBuyerCount: number;
  unitsSold: number;
} & ProductRatingSummary;

export type PublicProductPage = {
  products: PublicProduct[];
  nextCursor: string | null;
  total: number;
  brandCount: number;
};

export type ProductSearchFilter = {
  categoryId?: string;
  productTypeId?: string;
  brandId?: string;
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  thrift?: boolean;
  audiences?: readonly ProductAudience[];
};

export type ProductSearchParams = ProductSearchFilter & {
  query: string;
  limit: number;
  offset: number;
};

export type ProductSearchResult = {
  ids: string[];
  total: number;
  brandCount: number;
};

export type ProductSearchCursor = { offset: number };

export type ProductSuggestion = {
  id: string;
  name: string;
  brand: string;
  imageUrl: string | null;
};

export type PublicProductDetail = Omit<PublicProduct, "brand"> & {
  brand: { id: string; name: string };
  sizes: ProductSizeRecord[];
  isStretchable: boolean | null;
  hasSizeChart: boolean;
  images: string[];
  wornByCount: number;
  seenOnCreators: SeenOnCreator[];
  seller: SellerDisclosure | null;
} & ProductDisclosureFields;

export type SizeChartEntry = { sizeId: string; fitRange: FitRange | null };

export type ProductActivityScalarField = (typeof PRODUCT_ACTIVITY_SCALAR_FIELDS)[number];

export type ProductActivitySource = Pick<ProductRecord, ProductActivityScalarField> & {
  categories: { slug: string }[];
  images: { url: string }[];
  sizes: { label: string; fitRange: FitRange | null }[];
};

export type ProductActivityField =
  ProductActivityScalarField | "categories" | "images" | "sizes" | "sizeFitRanges";

export type ProductActivityState = Record<ProductActivityField, TrackedValue>;

export type DiscountActivityField = (typeof DISCOUNT_ACTIVITY_FIELDS)[number];

export type DiscountActivityState = Record<DiscountActivityField, TrackedValue>;
