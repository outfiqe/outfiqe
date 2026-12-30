import { PRODUCT_AUDIENCES_SHOWN_FOR, PRODUCT_SORT, type ProductAudience } from "@outfiqe/utils";
import { millisecondsInSecond } from "date-fns/constants";
import { LRUCache } from "lru-cache";

import { buildCursorPage, decodeCursor, encodeCursor } from "#lib/pagination.utils.js";
import { isUuid } from "#lib/uuid.utils.js";
import logger from "#lib/winston.utils.js";
import { categoryService } from "#modules/categories/category.service.js";
import { productTypeService } from "#modules/product-types/product-type.service.js";
import { SALE_RAIL_LIMIT } from "#modules/sale/sale.constants.js";
import { saleService } from "#modules/sale/sale.service.js";
import { trendingService } from "#modules/trending/trending.service.js";
import { wishlistRepository } from "#modules/wishlist/wishlist.repository.js";
import { cacheService } from "#redis/cache.service.js";
import { CACHE_TTL, redisKeys } from "#redis/redis.keys.js";
import { describeError } from "#redis/redis.utils.js";

import { AUTOCOMPLETE_LIMIT, TRENDING_LIMIT } from "../product.constants.js";
import { productErrors } from "../product.errors.js";
import type {
  AutocompleteQuery,
  ListBrandProductsQuery,
  ListFittingProductsQuery,
  ListPublicProductsQuery,
} from "../product.schemas.js";
import type {
  FittingProductPage,
  ProductSearchCursor,
  ProductSuggestion,
  PublicProduct,
  PublicProductDetail,
  PublicProductPage,
} from "../product.types.js";
import {
  hasCompleteSizeChart,
  recommendInStockFitSize,
  toPublicProduct,
  toSuggestion,
} from "../product.utils.js";
import { productSocialProofRepository } from "../social-proof/social-proof.repository.js";
import { productCatalogRepository } from "./catalog.repository.js";

const AUTOCOMPLETE_MEMORY_CACHE_MAX_ENTRIES = 500;
const AUTOCOMPLETE_CACHE_NAMESPACE = "product-autocomplete";

const autocompleteMemoryCache = new LRUCache<string, ProductSuggestion[]>({
  max: AUTOCOMPLETE_MEMORY_CACHE_MAX_ENTRIES,
  ttl: CACHE_TTL.PRODUCT_AUTOCOMPLETE * millisecondsInSecond,
});

const hydrateSavedFlags = async (
  products: PublicProduct[],
  viewerId?: string,
): Promise<PublicProduct[]> => {
  if (!viewerId || products.length === 0) return products;

  const savedProductIds = await wishlistRepository.listSavedProductIds(
    viewerId,
    products.map((product) => product.id),
  );
  return products.map((product) => ({ ...product, isSaved: savedProductIds.has(product.id) }));
};

type PublicProductFilters = Pick<
  ListPublicProductsQuery,
  "minPrice" | "maxPrice" | "inStock" | "thrift"
> & { categoryId?: string; productTypeId?: string; audiences?: readonly ProductAudience[] };

type PublicProductRow = Parameters<typeof toPublicProduct>[0];

const hasNoBrowseFilters = ({
  categoryId,
  productTypeId,
  minPrice,
  maxPrice,
  inStock,
  thrift,
  audiences,
}: PublicProductFilters): boolean =>
  !categoryId &&
  !productTypeId &&
  !minPrice &&
  !maxPrice &&
  !inStock &&
  thrift === undefined &&
  !audiences;

const toCountedProductPage = async (
  rows: PublicProductRow[],
  nextCursor: string | null,
  { total, brandCount }: { total: number; brandCount: number },
  viewerId?: string,
): Promise<PublicProductPage> => {
  const products = await hydrateSavedFlags(rows.map(toPublicProduct), viewerId);
  return { products, nextCursor, total, brandCount };
};

const searchPublicProducts = async (
  {
    categoryId,
    productTypeId,
    minPrice,
    maxPrice,
    inStock,
    thrift,
    audiences,
  }: PublicProductFilters,
  { query, cursor, limit }: { query: string; cursor?: string; limit: number },
  viewerId?: string,
): Promise<PublicProductPage> => {
  const offset = decodeCursor<ProductSearchCursor>(cursor)?.offset ?? 0;
  const { ids, total, brandCount } = await productCatalogRepository.searchProductIds({
    query,
    limit,
    offset,
    categoryId,
    productTypeId,
    minPrice,
    maxPrice,
    inStockOnly: inStock,
    thrift,
    audiences,
  });
  const rows = await productCatalogRepository.listApprovedByIds(ids);
  const nextOffset = offset + ids.length;
  const nextCursor =
    nextOffset < total ? encodeCursor<ProductSearchCursor>({ offset: nextOffset }) : null;

  return toCountedProductPage(rows, nextCursor, { total, brandCount }, viewerId);
};

const listTrendingBrowsePage = async (
  cursor: string | undefined,
  limit: number,
  viewerId?: string,
): Promise<PublicProductPage | null> => {
  const { ids, nextCursor } = await trendingService.listTrendingProductIds({ cursor, limit });
  const isColdStart = ids.length === 0 && !cursor;
  if (isColdStart) return null;

  const [rows, counts] = await Promise.all([
    productCatalogRepository.listApprovedByIds(ids),
    productCatalogRepository.countPublic({}),
  ]);
  return toCountedProductPage(rows, nextCursor, counts, viewerId);
};

const listSaleBrowsePage = async (
  cursor: string | undefined,
  limit: number,
  viewerId?: string,
): Promise<PublicProductPage | null> => {
  const { ids, nextCursor } = await saleService.listSaleProductIds({ cursor, limit });
  if (ids.length === 0 && !cursor) return null;

  const [rows, counts] = await Promise.all([
    productCatalogRepository.listApprovedByIds(ids),
    productCatalogRepository.countPublic({ sort: PRODUCT_SORT.ON_SALE }),
  ]);
  return toCountedProductPage(rows, nextCursor, counts, viewerId);
};

export const productCatalogService = {
  async autocomplete({ q }: AutocompleteQuery): Promise<ProductSuggestion[]> {
    const normalizedQuery = q.trim().toLowerCase();

    const memoryHit = autocompleteMemoryCache.get(normalizedQuery);
    if (memoryHit) return memoryHit;

    const cacheKey = redisKeys.cache(AUTOCOMPLETE_CACHE_NAMESPACE, normalizedQuery);
    try {
      const cached = await cacheService.get<ProductSuggestion[]>(cacheKey);
      if (cached) {
        autocompleteMemoryCache.set(normalizedQuery, cached);
        return cached;
      }
    } catch (error) {
      logger.warn(`Cache read failed for "${cacheKey}": ${describeError(error)}`);
    }

    const { ids } = await productCatalogRepository.searchProductIds({
      query: q,
      limit: AUTOCOMPLETE_LIMIT,
      offset: 0,
    });
    const rows = await productCatalogRepository.listApprovedByIds(ids);
    const suggestions = rows.map(toSuggestion);

    autocompleteMemoryCache.set(normalizedQuery, suggestions);
    try {
      await cacheService.set(cacheKey, suggestions, CACHE_TTL.PRODUCT_AUTOCOMPLETE);
    } catch (error) {
      logger.warn(`Cache write failed for "${cacheKey}": ${describeError(error)}`);
    }

    return suggestions;
  },

  async listPublic(
    {
      type: typeSlug,
      category,
      q,
      sort,
      minPrice,
      maxPrice,
      inStock,
      thrift,
      audience,
      cursor,
      limit,
    }: ListPublicProductsQuery,
    viewerId?: string,
  ): Promise<PublicProductPage> {
    const productTypeId = typeSlug ? (await productTypeService.getBySlug(typeSlug)).id : undefined;
    const categoryId = category ? (await categoryService.getBySlug(category)).id : undefined;

    const audiences = audience ? PRODUCT_AUDIENCES_SHOWN_FOR[audience] : undefined;
    const browseFilters = {
      categoryId,
      productTypeId,
      minPrice,
      maxPrice,
      inStock,
      thrift,
      audiences,
    };

    if (q) return searchPublicProducts(browseFilters, { query: q, cursor, limit }, viewerId);

    if (sort === PRODUCT_SORT.TRENDING && hasNoBrowseFilters(browseFilters)) {
      const trendingPage = await listTrendingBrowsePage(cursor, limit, viewerId);
      if (trendingPage) return trendingPage;
    }

    if (sort === PRODUCT_SORT.ON_SALE && hasNoBrowseFilters(browseFilters)) {
      const salePage = await listSaleBrowsePage(cursor, limit, viewerId);
      if (salePage) return salePage;
    }

    const keysetCursor = cursor && isUuid(cursor) ? cursor : undefined;
    const filter = {
      categoryId,
      productTypeId,
      minPrice,
      maxPrice,
      inStockOnly: inStock,
      thrift,
      audiences,
      sort,
    };
    const [rows, counts] = await Promise.all([
      productCatalogRepository.listPublic({ ...filter, cursor: keysetCursor, limit }),
      productCatalogRepository.countPublic(filter),
    ]);

    const { items: pagedProducts, nextCursor } = buildCursorPage(rows, limit, (row) => row.id);

    const products = await hydrateSavedFlags(pagedProducts.map(toPublicProduct), viewerId);
    return {
      products,
      nextCursor,
      total: counts.total,
      brandCount: counts.brandCount,
    };
  },

  async getPublicDetail(id: string, viewerId?: string): Promise<PublicProductDetail> {
    const product = await productCatalogRepository.findPublicById(id);
    if (!product) throw productErrors.notFound();

    const { brandId, brand, sizes, images, wornByCount, productType, isStretchable, seller } =
      product;
    const {
      description,
      material,
      countryOfOrigin,
      careInstructions,
      warrantyTerms,
      manufacturerName,
    } = product;
    const { supportsFitRanges } = productType;

    const [seenOnCreators, isSaved] = await Promise.all([
      productSocialProofRepository.listSeenOnCreators(id),
      viewerId ? wishlistRepository.isSaved(viewerId, id) : false,
    ]);

    return {
      ...toPublicProduct(product),
      brand: { id: brandId, name: brand.name },
      sizes: supportsFitRanges ? sizes : sizes.map((size) => ({ ...size, fitRange: null })),
      isStretchable: supportsFitRanges ? isStretchable : null,
      hasSizeChart: hasCompleteSizeChart(supportsFitRanges, sizes),
      images: images.map((image) => image.url),
      wornByCount,
      seenOnCreators,
      isSaved,
      description,
      material,
      countryOfOrigin,
      careInstructions,
      warrantyTerms,
      manufacturerName,
      seller,
    };
  },

  async listFitting(
    { heightCm, weightKg, type: typeSlug, category, cursor, limit }: ListFittingProductsQuery,
    viewerId?: string,
  ): Promise<FittingProductPage> {
    const productTypeId = typeSlug ? (await productTypeService.getBySlug(typeSlug)).id : undefined;
    const categoryId = category ? (await categoryService.getBySlug(category)).id : undefined;
    const fitMeasurements = { heightCm, weightKg };
    const filter = { categoryId, productTypeId, fitMeasurements };

    const [rows, { total }] = await Promise.all([
      productCatalogRepository.listFitting({ ...filter, cursor, limit }),
      productCatalogRepository.countPublic(filter),
    ]);
    const { items: pagedRows, nextCursor } = buildCursorPage(rows, limit, (row) => row.id);
    const publicProducts = await hydrateSavedFlags(pagedRows.map(toPublicProduct), viewerId);
    const recommendedSizeByProductId = new Map(
      pagedRows.map((row) => [row.id, recommendInStockFitSize(row, fitMeasurements)]),
    );

    return {
      products: publicProducts.map((publicProduct) => ({
        ...publicProduct,
        recommendedSize: recommendedSizeByProductId.get(publicProduct.id) ?? null,
      })),
      nextCursor,
      total,
    };
  },

  async listPublicByBrand(
    brandId: string,
    { type: typeSlug, cursor, limit }: ListBrandProductsQuery,
    viewerId?: string,
  ): Promise<PublicProductPage> {
    const productTypeId = typeSlug ? (await productTypeService.getBySlug(typeSlug)).id : undefined;

    const [rows, counts] = await Promise.all([
      productCatalogRepository.listPublic({ brandId, productTypeId, cursor, limit }),
      productCatalogRepository.countPublic({ brandId, productTypeId }),
    ]);

    const { items: pagedProducts, nextCursor } = buildCursorPage(rows, limit, (row) => row.id);

    const products = await hydrateSavedFlags(pagedProducts.map(toPublicProduct), viewerId);
    return {
      products,
      nextCursor,
      total: counts.total,
      brandCount: counts.brandCount,
    };
  },

  async listTrending(viewerId?: string): Promise<PublicProduct[]> {
    const rankedIds = await trendingService.getTrendingProductIds(TRENDING_LIMIT);
    const rows =
      rankedIds.length > 0
        ? await productCatalogRepository.listApprovedByIds(rankedIds)
        : await productCatalogRepository.listTrending();
    return hydrateSavedFlags(rows.map(toPublicProduct), viewerId);
  },

  async listSale(viewerId?: string): Promise<PublicProduct[]> {
    const rankedIds = await saleService.getSaleProductIds(viewerId, SALE_RAIL_LIMIT);
    if (rankedIds.length === 0) return [];
    const rows = await productCatalogRepository.listApprovedByIds(rankedIds);
    return hydrateSavedFlags(rows.map(toPublicProduct), viewerId);
  },

  async listNewArrivals(viewerId?: string): Promise<PublicProduct[]> {
    const rows = await productCatalogRepository.listNewArrivals();
    return hydrateSavedFlags(rows.map(toPublicProduct), viewerId);
  },
};
