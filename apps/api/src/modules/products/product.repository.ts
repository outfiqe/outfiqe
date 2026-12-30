import { SELLABLE_BRAND_WHERE } from "#constants/sellable-brand.constants.js";
import { prisma } from "#db/prisma.js";
import { AccountStatus, ProductStatus } from "#generated/prisma/enums.js";
import { SIZE_FIT_COLUMNS_SELECT, toFitColumns, toFitRange } from "#lib/fit-range.utils.js";
import type { DbClient } from "#types/db.types.js";

import { productAudienceRepository } from "./audience/audience.repository.js";
import { productCatalogRepository } from "./catalog/catalog.repository.js";
import { productDiscountRepository } from "./discounts/discount.repository.js";
import { productInventoryRepository } from "./inventory/inventory.repository.js";
import {
  toWithTotalStockAndSizes,
  withActiveDiscount,
  withBrandAndCategories,
  withReviewDetails,
  withTotalStockAndSizes,
} from "./product.query-helpers.js";
import type {
  CreateProductInput,
  ProductActivitySource,
  ProductForReview,
  ProductRecord,
  ProductWithStockSizesAndImages,
  SizeChartEntry,
  UpdateProductInput,
} from "./product.types.js";
import { productSocialProofRepository } from "./social-proof/social-proof.repository.js";

export type { DbClient } from "#types/db.types.js";

const withImages = {
  images: { orderBy: { sortOrder: "asc" as const }, select: { url: true } },
};

const ACTIVITY_SCALAR_SELECT = {
  name: true,
  price: true,
  productTypeId: true,
  lowStock: true,
  description: true,
  material: true,
  countryOfOrigin: true,
  careInstructions: true,
  warrantyTerms: true,
  manufacturerName: true,
  sizeStandardId: true,
  isStretchable: true,
  audience: true,
  isThrift: true,
  thriftConditionRating: true,
  thriftConditionNotes: true,
} as const;

const findSavedImageAssetIds = async (
  client: DbClient,
  productId: string,
): Promise<Map<string, string | null>> => {
  const savedImages = await client.productImage.findMany({
    where: { productId },
    select: { url: true, imageAssetId: true },
  });
  return new Map(savedImages.map(({ url, imageAssetId }) => [url, imageAssetId]));
};

export const productRepository = {
  async create(
    client: DbClient,
    input: CreateProductInput,
  ): Promise<ProductWithStockSizesAndImages> {
    const { imageUrls, imageAssetIds, categoryIds, sizes: sizeInputs, ...rest } = input;
    const product = await client.product.create({
      data: {
        ...rest,
        categories: { connect: categoryIds.map((id) => ({ id })) },
        imageUrl: imageUrls?.[0],
        images: imageUrls?.length
          ? {
              create: imageUrls.map((url, sortOrder) => ({
                url,
                sortOrder,
                imageAssetId: imageAssetIds?.[sortOrder] ?? null,
              })),
            }
          : undefined,
        sizes: {
          create: sizeInputs.map(({ label, stock, sortOrder, fitRange }) => ({
            label,
            stock,
            inStock: stock > 0,
            sortOrder,
            ...toFitColumns(fitRange),
          })),
        },
      },
      include: { ...withBrandAndCategories, ...withImages, ...withActiveDiscount() },
    });
    return toWithTotalStockAndSizes(product);
  },

  async update(
    client: DbClient,
    id: string,
    input: UpdateProductInput,
  ): Promise<ProductWithStockSizesAndImages> {
    const { imageUrls, imageAssetIds, categoryIds, sizes, ...rest } = input;
    const savedImageAssetIds = imageUrls ? await findSavedImageAssetIds(client, id) : undefined;
    const product = await client.product.update({
      where: { id },
      data: {
        ...rest,
        ...(categoryIds ? { categories: { set: categoryIds.map((id) => ({ id })) } } : {}),
        ...(imageUrls
          ? {
              imageUrl: imageUrls[0],
              images: {
                deleteMany: {},
                create: imageUrls.map((url, sortOrder) => ({
                  url,
                  sortOrder,
                  imageAssetId: imageAssetIds?.[sortOrder] ?? savedImageAssetIds?.get(url) ?? null,
                })),
              },
            }
          : {}),
        ...(sizes
          ? {
              sizes: {
                deleteMany: {},
                create: sizes.map(({ label, stock, sortOrder, fitRange }) => ({
                  label,
                  stock,
                  inStock: stock > 0,
                  sortOrder,
                  ...toFitColumns(fitRange),
                })),
              },
            }
          : {}),
      },
      include: { ...withBrandAndCategories, ...withImages, ...withActiveDiscount() },
    });
    return toWithTotalStockAndSizes(product);
  },

  async approve(id: string, reviewedById: string): Promise<ProductRecord> {
    return prisma.product.update({
      where: { id },
      data: { status: ProductStatus.APPROVED, reviewedAt: new Date(), reviewedById },
    });
  },

  async reject(
    id: string,
    reviewedById: string,
    client: DbClient = prisma,
  ): Promise<ProductRecord> {
    return client.product.update({
      where: { id },
      data: { status: ProductStatus.REJECTED, reviewedAt: new Date(), reviewedById },
    });
  },

  async findById(id: string): Promise<ProductRecord | null> {
    return prisma.product.findUnique({ where: { id } });
  },

  async findForCheckout(id: string) {
    return prisma.product.findUnique({
      where: { id },
      include: { brand: { select: { accountStatus: true, sellingHeldAt: true } } },
    });
  },

  async findActivitySource(client: DbClient, id: string): Promise<ProductActivitySource> {
    const { sizes, ...product } = await client.product.findUniqueOrThrow({
      where: { id },
      select: {
        ...ACTIVITY_SCALAR_SELECT,
        categories: { select: { slug: true } },
        images: { orderBy: { sortOrder: "asc" }, select: { url: true } },
        sizes: {
          orderBy: { sortOrder: "asc" },
          select: { label: true, ...SIZE_FIT_COLUMNS_SELECT },
        },
      },
    });
    return {
      ...product,
      sizes: sizes.map(({ label, ...fitColumns }) => ({ label, fitRange: toFitRange(fitColumns) })),
    };
  },

  async softDelete(client: DbClient, id: string): Promise<void> {
    await client.product.update({ where: { id }, data: { deletedAt: new Date() } });
  },

  async hasListedProducts(brandId: string): Promise<boolean> {
    const listedProduct = await prisma.product.findFirst({
      where: { brandId, deletedAt: null },
      select: { id: true },
    });
    return listedProduct !== null;
  },

  async findApprovedByIds(ids: string[]): Promise<ProductRecord[]> {
    return prisma.product.findMany({
      where: {
        id: { in: ids },
        status: ProductStatus.APPROVED,
        deletedAt: null,
        brand: SELLABLE_BRAND_WHERE,
      },
    });
  },

  async listByBrandId(
    brandId: string,
    params: { search?: string; isUnlabelled?: boolean; cursor?: string; limit: number },
  ): Promise<ProductWithStockSizesAndImages[]> {
    const rows = await prisma.product.findMany({
      where: {
        brandId,
        deletedAt: null,
        audience: params.isUnlabelled ? null : undefined,
        ...(params.search ? { name: { contains: params.search, mode: "insensitive" } } : {}),
      },
      include: { ...withBrandAndCategories, ...withImages, ...withActiveDiscount() },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: params.limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
    });
    return withTotalStockAndSizes(rows);
  },

  async findByBrandId(
    brandId: string,
    productId: string,
  ): Promise<ProductWithStockSizesAndImages | null> {
    const row = await prisma.product.findFirst({
      where: { id: productId, brandId, deletedAt: null },
      include: { ...withBrandAndCategories, ...withImages, ...withActiveDiscount() },
    });
    if (!row) return null;
    const [product] = await withTotalStockAndSizes([row]);
    return product ?? null;
  },

  async listForReview(
    status: ProductStatus,
    params: { cursor?: string; limit: number; isThrift?: boolean; isUnlabelled?: boolean },
  ): Promise<ProductForReview[]> {
    const rows = await prisma.product.findMany({
      where: {
        status,
        deletedAt: null,
        isThrift: params.isThrift,
        audience: params.isUnlabelled ? null : undefined,
      },
      include: withReviewDetails,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: params.limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
    });
    return withTotalStockAndSizes(rows);
  },

  async updateSizeChart(
    client: DbClient,
    productId: string,
    isStretchable: boolean | null,
    sizeChartEntries: SizeChartEntry[],
  ): Promise<{ updatedSizeCount: number; product: ProductWithStockSizesAndImages }> {
    let updatedSizeCount = 0;
    for (const { sizeId, fitRange } of sizeChartEntries) {
      const { count } = await client.productSize.updateMany({
        where: { id: sizeId, productId },
        data: toFitColumns(fitRange),
      });
      updatedSizeCount += count;
    }
    const product = await client.product.update({
      where: { id: productId },
      data: { isStretchable },
      include: { ...withBrandAndCategories, ...withImages, ...withActiveDiscount() },
    });
    return { updatedSizeCount, product: toWithTotalStockAndSizes(product) };
  },

  ...productAudienceRepository,

  ...productCatalogRepository,

  ...productInventoryRepository,

  ...productSocialProofRepository,

  ...productDiscountRepository,
};
