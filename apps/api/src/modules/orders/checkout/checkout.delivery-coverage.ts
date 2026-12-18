import { HTTP_STATUS } from "#constants/http.constants.js";
import { PaymentMethod } from "#generated/prisma/enums.js";
import { AppError } from "#middlewares/error-handler.js";
import { brandRepository } from "#modules/brands/brand.repository.js";
import { cartRepository } from "#modules/cart/cart.repository.js";
import { isCartRowSellable } from "#modules/cart/cart.utils.js";
import { deliveryZoneService } from "#modules/delivery-zones/delivery-zone.service.js";
import { locationService } from "#modules/locations/location.service.js";
import { logisticsFlowService } from "#modules/logistics/flow/flow.service.js";
import type {
  BrandDeliveryCoverage,
  FulfilmentAssignment,
} from "#modules/logistics/flow/flow.types.js";
import {
  isDeliverableBrand,
  toHubFulfilmentAssignment,
} from "#modules/logistics/flow/flow.utils.js";
import { logisticsLocationCoverage } from "#modules/logistics/logistics.location-coverage.js";
import { productRepository } from "#modules/products/product.repository.js";

import type { CheckoutDeliveryCoverageQuery } from "../order.schemas.js";
import type { CheckoutDeliveryCoverageView, CheckoutDeliveryQuoteView } from "../order.types.js";
import { calculateBrandDiscountedSubtotal } from "./checkout.pricing.js";

const NONE = 0;

export const checkoutDeliveryErrors = {
  undeliverable: (brandIds: string[]) =>
    new AppError(
      "DELIVERY_UNAVAILABLE",
      "We can't deliver some items in your bag to this address yet. Choose another delivery address.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
      { brandIds },
    ),
  cashOnDeliveryUnavailable: (brandIds: string[]) =>
    new AppError(
      "COD_UNAVAILABLE_AREA",
      "Cash on delivery isn't available for this address yet. Please pay online.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
      { brandIds },
    ),
};

const brandIdsWhere = (
  coverage: readonly BrandDeliveryCoverage[],
  isMissing: (brandCoverage: BrandDeliveryCoverage) => boolean,
): string[] => coverage.filter(isMissing).map(({ brandId }) => brandId);

const cannotCollectCash = (brandCoverage: BrandDeliveryCoverage): boolean =>
  !isDeliverableBrand(brandCoverage) || !brandCoverage.canCollectCash;

export const toCheckoutHubAssignments = (
  coverage: readonly BrandDeliveryCoverage[],
  requiresCashOnDelivery: boolean,
): FulfilmentAssignment[] => {
  const undeliverableBrandIds = brandIdsWhere(coverage, (brand) => !isDeliverableBrand(brand));
  if (undeliverableBrandIds.length > NONE) {
    throw checkoutDeliveryErrors.undeliverable(undeliverableBrandIds);
  }
  const cashlessBrandIds = brandIdsWhere(coverage, cannotCollectCash);
  if (requiresCashOnDelivery && cashlessBrandIds.length > NONE) {
    throw checkoutDeliveryErrors.cashOnDeliveryUnavailable(cashlessBrandIds);
  }
  return coverage.filter(isDeliverableBrand).map(toHubFulfilmentAssignment);
};

type BagLine = { productId: string; brandId: string; listUnitPrice: number; qty: number };

const loadBagLines = async (
  userId: string,
  {
    buyNowProductId,
    buyNowQty,
  }: Pick<CheckoutDeliveryCoverageQuery, "buyNowProductId" | "buyNowQty">,
): Promise<BagLine[]> => {
  if (buyNowProductId) {
    const product = await productRepository.findById(buyNowProductId);
    if (!product) return [];
    return [
      {
        productId: product.id,
        brandId: product.brandId,
        listUnitPrice: product.price,
        qty: buyNowQty,
      },
    ];
  }
  const { id: cartId } = await cartRepository.getOrCreateCart(userId);
  const cartRows = await cartRepository.listItems(cartId);
  return cartRows.filter(isCartRowSellable).map(({ productId, qty, product }) => ({
    productId,
    brandId: product.brandId,
    listUnitPrice: product.price,
    qty,
  }));
};

const describeQuote = async (
  locationId: string,
  lines: BagLine[],
): Promise<CheckoutDeliveryQuoteView | null> => {
  if (lines.length === NONE) return null;
  const subtotal = await calculateBrandDiscountedSubtotal(lines, new Date());
  const { deliveryFee, codHandlingFee, freeDeliveryThreshold, estimatedDelivery } =
    await deliveryZoneService.quoteForLocation({
      locationId,
      subtotal,
      paymentMethod: PaymentMethod.COD,
    });
  return { deliveryFee, codHandlingFee, freeDeliveryThreshold, estimatedDelivery };
};

const UNSERVED_AREA_COVERAGE: CheckoutDeliveryCoverageView = {
  canDeliver: false,
  canPayCashOnDelivery: false,
  isAreaServed: false,
  undeliverableBrands: [],
  quote: null,
};

export const checkoutDeliveryCoverageService = {
  async describeCoverage(
    userId: string,
    query: CheckoutDeliveryCoverageQuery,
  ): Promise<CheckoutDeliveryCoverageView> {
    const { locationId } = query;
    const { isDeliverable } = await locationService.describeSelectableLocation(locationId);
    if (!isDeliverable) return UNSERVED_AREA_COVERAGE;
    const lines = await loadBagLines(userId, query);
    const brandIds = [...new Set(lines.map(({ brandId }) => brandId))];
    const [coverage, isAreaServed, quote] = await Promise.all([
      logisticsFlowService.resolveDeliveryCoverageForBrands({
        brandIds,
        deliveryLocationId: locationId,
      }),
      logisticsLocationCoverage.isAreaServed(locationId),
      describeQuote(locationId, lines),
    ]);
    const undeliverableBrandIds = brandIdsWhere(coverage, (brand) => !isDeliverableBrand(brand));
    const undeliverableBrands =
      undeliverableBrandIds.length === NONE
        ? []
        : (await brandRepository.findManyByIds(undeliverableBrandIds)).map(({ id, name }) => ({
            id,
            name,
          }));
    return {
      canDeliver: undeliverableBrandIds.length === NONE,
      canPayCashOnDelivery: brandIdsWhere(coverage, cannotCollectCash).length === NONE,
      isAreaServed,
      undeliverableBrands,
      quote,
    };
  },
};
