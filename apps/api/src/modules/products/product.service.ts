import { BrandPermission } from "#constants/enums/brand-permission.enum.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { requireBrandAccess } from "#lib/brand-guard.utils.js";
import { buildCursorPage } from "#lib/pagination.utils.js";
import { isForeignKeyConstraintError } from "#lib/prisma.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";
import { sellingHoldService } from "#modules/brand-compliance/selling-hold.service.js";
import { categoryService } from "#modules/categories/category.service.js";
import { imageProcessingService } from "#modules/image-processing/image-processing.service.js";
import { logisticsErrors } from "#modules/logistics/logistics.errors.js";
import { logisticsPickupCoverage } from "#modules/logistics/logistics.pickup-coverage.js";
import { productTypeService } from "#modules/product-types/product-type.service.js";
import { sizeStandardService } from "#modules/size-standards/size-standard.service.js";

import { productAudienceService } from "./audience/audience.service.js";
import { productCatalogService } from "./catalog/catalog.service.js";
import { productDiscountService } from "./discounts/discount.service.js";
import { productInventoryService, recordNewSizeStock } from "./inventory/inventory.service.js";
import {
  recordProductCreated,
  recordProductDeleted,
  recordProductUpdated,
  recordSizeChartChanged,
} from "./product.activity.js";
import { productErrors } from "./product.errors.js";
import { assertBusinessDetailsProvided, requireOwnedProduct } from "./product.guards.js";
import { announceSteepPriceDrop } from "./product.price-alert.js";
import { productRepository } from "./product.repository.js";
import type {
  CreateProductBody,
  ListMineProductsQuery,
  StandardSizeInput,
  UpdateProductBody,
  UpdateSizeChartBody,
} from "./product.schemas.js";
import type {
  CreateProductSizeInput,
  ProductBrandSummary,
  ProductBrandSummaryPage,
} from "./product.types.js";
import { toBrandSummary } from "./product.utils.js";
import { productReviewService } from "./review/review.service.js";
import { productSocialProofService } from "./social-proof/social-proof.service.js";

const NO_STOCK = 0;

const assertRequiredDisclosures = async ({
  material,
  countryOfOrigin,
}: Pick<CreateProductBody, "material" | "countryOfOrigin">): Promise<void> => {
  if (material && countryOfOrigin) return;
  if (await sellingHoldService.isEnforced()) throw productErrors.disclosureRequired();
};

const resolveSizeInputs = async (
  brandId: string,
  sizeStandardId: string | undefined,
  sizes: StandardSizeInput[],
): Promise<CreateProductSizeInput[]> => {
  if (!sizeStandardId) {
    throw new AppError(
      "SIZE_STANDARD_REQUIRED",
      "Pick the size standard these sizes come from.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    );
  }
  const sizeInputByLabelId = new Map(sizes.map((size) => [size.standardLabelId, size]));
  const ownedLabels = await sizeStandardService.getOwnedLabelsInStandardOrder(
    brandId,
    sizeStandardId,
    [...sizeInputByLabelId.keys()],
  );

  return ownedLabels.map(({ id, label }, sortOrder) => {
    const sizeInput = sizeInputByLabelId.get(id);
    return {
      label,
      sortOrder,
      stock: sizeInput?.stock ?? NO_STOCK,
      fitRange: sizeInput?.fitRange ?? null,
    };
  });
};

const assertFitDataAllowed = (
  supportsFitRanges: boolean,
  isStretchable: boolean | null | undefined,
  sizes: { fitRange: CreateProductSizeInput["fitRange"] }[],
): void => {
  const hasFitData =
    (isStretchable !== undefined && isStretchable !== null) ||
    sizes.some(({ fitRange }) => fitRange !== null);
  if (!supportsFitRanges && hasFitData) {
    throw productErrors.fitRangesNotSupported();
  }
};

const resolveSizesForTypeChange = async (
  brandId: string,
  sizeStandardId: UpdateProductBody["sizeStandardId"],
  sizes: UpdateProductBody["sizes"],
): Promise<CreateProductSizeInput[]> => {
  if (!sizes || sizes.length === 0) {
    throw new AppError(
      "SIZES_REQUIRED",
      "Add at least one size for the new product type.",
      HTTP_STATUS.BAD_REQUEST,
    );
  }
  return resolveSizeInputs(brandId, sizeStandardId, sizes);
};

const assertFitDataFitsProductType = async (
  targetProductType: Awaited<ReturnType<typeof productTypeService.getActiveBySlug>> | undefined,
  currentProductTypeId: string,
  isStretchable: UpdateProductBody["isStretchable"],
  sizeChanges: CreateProductSizeInput[] | undefined,
): Promise<void> => {
  const effectiveProductType =
    targetProductType ??
    (isStretchable === undefined
      ? undefined
      : await productTypeService.getById(currentProductTypeId));
  if (effectiveProductType) {
    assertFitDataAllowed(effectiveProductType.supportsFitRanges, isStretchable, sizeChanges ?? []);
  }
};

const saveProductUpdate = (
  { brandId, actor, productId }: { brandId: string; actor: BrandActor; productId: string },
  productChanges: Parameters<typeof productRepository.update>[2],
  hasSizeChanges: boolean,
) =>
  prisma.$transaction(async (tx) => {
    const before = await productRepository.findActivitySource(tx, productId);
    const savedProduct = await productRepository.update(tx, productId, productChanges);
    if (hasSizeChanges) await recordNewSizeStock(tx, savedProduct.id, savedProduct.sizes);
    await recordProductUpdated(tx, { brandId, actor, productId, before, after: savedProduct });
    return savedProduct;
  });

const rethrowAsProductUpdateError = (error: unknown): never => {
  if (isForeignKeyConstraintError(error)) {
    throw new AppError(
      "SIZES_IN_USE",
      "Can't change product type — some of its current sizes already have orders and can't be removed.",
      HTTP_STATUS.CONFLICT,
    );
  }
  throw error;
};

export const productService = {
  async create(
    actor: BrandActor,
    {
      categories: categorySlugs,
      name,
      price,
      type,
      imageUrls,
      imageAssetIds,
      lowStock,
      sizes,
      sizeStandardId,
      isStretchable,
      audience,
      isThrift,
      thriftConditionRating,
      thriftConditionNotes,
      description,
      material,
      countryOfOrigin,
      careInstructions,
      warrantyTerms,
      manufacturerName,
    }: CreateProductBody,
  ): Promise<ProductBrandSummary> {
    const brandId = await requireBrandAccess(actor, BrandPermission.PRODUCTS_CREATE);
    if (await sellingHoldService.isEnforced()) await assertBusinessDetailsProvided(brandId);
    if (!(await logisticsPickupCoverage.isBrandPickupCovered(brandId))) {
      throw logisticsErrors.pickupAddressRequired();
    }
    if (imageAssetIds?.length) {
      await imageProcessingService.assertAssetsOwnedBy(imageAssetIds, actor.userId);
    }
    await assertRequiredDisclosures({ material, countryOfOrigin });
    const productType = await productTypeService.getActiveBySlug(type);
    const categories = await categoryService.getManyBySlugs(categorySlugs);
    const resolvedSizes = await resolveSizeInputs(brandId, sizeStandardId, sizes);
    assertFitDataAllowed(productType.supportsFitRanges, isStretchable, resolvedSizes);

    const productInput = {
      brandId,
      name,
      price,
      productTypeId: productType.id,
      categoryIds: categories.map((category) => category.id),
      imageUrls,
      imageAssetIds,
      lowStock,
      audience,
      isThrift,
      thriftConditionRating: isThrift ? thriftConditionRating : undefined,
      thriftConditionNotes: isThrift ? thriftConditionNotes : undefined,
      sizeStandardId,
      isStretchable,
      sizes: resolvedSizes,
      description,
      material,
      countryOfOrigin,
      careInstructions,
      warrantyTerms,
      manufacturerName,
    };

    const product = await prisma.$transaction(async (tx) => {
      const createdProduct = await productRepository.create(tx, productInput);
      await recordNewSizeStock(tx, createdProduct.id, createdProduct.sizes);
      await recordProductCreated(tx, {
        brandId,
        actor,
        productId: createdProduct.id,
        name: createdProduct.name,
        price: createdProduct.price,
      });
      return createdProduct;
    });

    return toBrandSummary(product);
  },

  async update(
    actor: BrandActor,
    productId: string,
    {
      categories,
      name,
      price,
      type,
      imageUrls,
      imageAssetIds,
      lowStock,
      sizes,
      sizeStandardId,
      isStretchable,
      audience,
      isThrift,
      thriftConditionRating,
      thriftConditionNotes,
      description,
      material,
      countryOfOrigin,
      careInstructions,
      warrantyTerms,
      manufacturerName,
    }: UpdateProductBody,
  ): Promise<ProductBrandSummary> {
    const brandId = await requireBrandAccess(actor, BrandPermission.PRODUCTS_EDIT);
    const product = await requireOwnedProduct(productId, brandId);
    if (price !== undefined && price !== product.price) {
      await requireBrandAccess(actor, BrandPermission.PRICES_MANAGE);
    }
    const targetProductType = type ? await productTypeService.getActiveBySlug(type) : undefined;
    const isTypeChange =
      targetProductType !== undefined && targetProductType.id !== product.productTypeId;
    if (isTypeChange) {
      await requireBrandAccess(actor, BrandPermission.STOCK_MANAGE);
    }
    if (imageAssetIds?.length) {
      await imageProcessingService.assertAssetsOwnedBy(imageAssetIds, actor.userId);
    }

    const categoryIds = categories
      ? (await categoryService.getManyBySlugs(categories)).map((category) => category.id)
      : undefined;

    const sizeChanges = isTypeChange
      ? await resolveSizesForTypeChange(brandId, sizeStandardId, sizes)
      : undefined;

    await assertFitDataFitsProductType(
      targetProductType,
      product.productTypeId,
      isStretchable,
      sizeChanges,
    );
    const stretchAfterTypeChange =
      isTypeChange && !targetProductType.supportsFitRanges ? null : isStretchable;

    try {
      const updatedProduct = await saveProductUpdate(
        { brandId, actor, productId },
        {
          name,
          price,
          productTypeId: targetProductType?.id,
          categoryIds,
          imageUrls,
          imageAssetIds,
          lowStock,
          sizes: sizeChanges,
          sizeStandardId: isTypeChange ? sizeStandardId : undefined,
          isStretchable: stretchAfterTypeChange,
          audience,
          isThrift,
          thriftConditionRating: isThrift === false ? null : (thriftConditionRating ?? undefined),
          thriftConditionNotes: isThrift === false ? null : (thriftConditionNotes ?? undefined),
          description,
          material,
          countryOfOrigin,
          careInstructions,
          warrantyTerms,
          manufacturerName,
        },
        sizeChanges !== undefined,
      );
      await announceSteepPriceDrop({
        brandId,
        actorUserId: actor.userId,
        productId,
        productName: updatedProduct.name,
        priceBefore: product.price,
        priceAfter: updatedProduct.price,
      });
      return toBrandSummary(updatedProduct);
    } catch (error) {
      return rethrowAsProductUpdateError(error);
    }
  },

  async delete(actor: BrandActor, productId: string): Promise<void> {
    const brandId = await requireBrandAccess(actor, BrandPermission.PRODUCTS_EDIT);
    const { name } = await requireOwnedProduct(productId, brandId);
    await prisma.$transaction(async (tx) => {
      await productRepository.softDelete(tx, productId);
      await recordProductDeleted(tx, { brandId, actor, productId, name });
    });
  },

  async updateSizeChart(
    actor: BrandActor,
    productId: string,
    { isStretchable, sizes: sizeChartEntries }: UpdateSizeChartBody,
  ): Promise<ProductBrandSummary> {
    const brandId = await requireBrandAccess(actor, BrandPermission.PRODUCTS_EDIT);
    const product = await requireOwnedProduct(productId, brandId);
    const productType = await productTypeService.getById(product.productTypeId);
    if (!productType.supportsFitRanges) {
      throw productErrors.fitRangesNotSupported();
    }

    const updatedProduct = await prisma.$transaction(async (tx) => {
      const before = await productRepository.findActivitySource(tx, productId);
      const { updatedSizeCount, product: savedProduct } = await productRepository.updateSizeChart(
        tx,
        productId,
        isStretchable,
        sizeChartEntries,
      );
      if (updatedSizeCount !== sizeChartEntries.length) {
        throw productErrors.sizeNotFound();
      }
      await recordSizeChartChanged(tx, { brandId, actor, productId, before, after: savedProduct });
      return savedProduct;
    });
    return toBrandSummary(updatedProduct);
  },

  async listMine(
    actor: BrandActor,
    { search, isUnlabelled, cursor, limit }: ListMineProductsQuery,
  ): Promise<ProductBrandSummaryPage> {
    const brandId = await requireBrandAccess(actor, BrandPermission.PRODUCTS_VIEW);
    const rows = await productRepository.listByBrandId(brandId, {
      search,
      isUnlabelled,
      cursor,
      limit,
    });

    const { items: pagedProducts, nextCursor } = buildCursorPage(rows, limit, (row) => row.id);
    return { products: pagedProducts.map(toBrandSummary), nextCursor };
  },

  async getMineById(actor: BrandActor, productId: string): Promise<ProductBrandSummary> {
    const brandId = await requireBrandAccess(actor, BrandPermission.PRODUCTS_VIEW);
    const product = await productRepository.findByBrandId(brandId, productId);
    if (!product) throw productErrors.notFound();
    return toBrandSummary(product);
  },

  ...productAudienceService,

  ...productCatalogService,

  ...productDiscountService,

  ...productInventoryService,

  ...productReviewService,

  ...productSocialProofService,
};
