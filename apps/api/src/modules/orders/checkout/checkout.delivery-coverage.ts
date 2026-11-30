import { PLATFORM_DEFAULT_COUNTRY_CODE } from "#constants/country.constants.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { AppError } from "#middlewares/error-handler.js";
import { brandRepository } from "#modules/brands/brand.repository.js";
import { cartRepository } from "#modules/cart/cart.repository.js";
import { deliveryZoneService } from "#modules/delivery-zones/delivery-zone.service.js";
import { logisticsFlowService } from "#modules/logistics/flow/flow.service.js";
import type {
  BrandDeliveryCoverage,
  FulfilmentAssignment,
} from "#modules/logistics/flow/flow.types.js";
import {
  isDeliverableBrand,
  toHubFulfilmentAssignment,
} from "#modules/logistics/flow/flow.utils.js";
import { productRepository } from "#modules/products/product.repository.js";

import type { CheckoutDeliveryCoverageQuery } from "../order.schemas.js";
import type { CheckoutDeliveryCoverageView } from "../order.types.js";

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

const listBagBrandIds = async (
  userId: string,
  buyNowProductId: string | undefined,
): Promise<string[]> => {
  if (buyNowProductId) {
    const product = await productRepository.findById(buyNowProductId);
    return product ? [product.brandId] : [];
  }
  const { id: cartId } = await cartRepository.getOrCreateCart(userId);
  const cartRows = await cartRepository.listItems(cartId);
  return [...new Set(cartRows.map(({ product }) => product.brandId))];
};

const UNLISTED_CITY_COVERAGE: CheckoutDeliveryCoverageView = {
  canDeliver: false,
  canPayCashOnDelivery: false,
  undeliverableBrands: [],
};

export const checkoutDeliveryCoverageService = {
  async describeCoverage(
    userId: string,
    { city, buyNowProductId }: CheckoutDeliveryCoverageQuery,
  ): Promise<CheckoutDeliveryCoverageView> {
    const countryCode = PLATFORM_DEFAULT_COUNTRY_CODE;
    if (!(await deliveryZoneService.isCityListed(city, countryCode))) {
      return UNLISTED_CITY_COVERAGE;
    }
    const brandIds = await listBagBrandIds(userId, buyNowProductId);
    const coverage = await logisticsFlowService.resolveDeliveryCoverage({
      brandIds,
      deliveryCity: city,
      countryCode,
    });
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
      undeliverableBrands,
    };
  },
};
