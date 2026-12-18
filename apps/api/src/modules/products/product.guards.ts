import { BrandVerificationStatus } from "#generated/prisma/enums.js";
import { brandComplianceRepository } from "#modules/brand-compliance/brand-compliance.repository.js";

import { productErrors } from "./product.errors.js";
import { productRepository } from "./product.repository.js";
import type { ProductRecord } from "./product.types.js";

const STATUSES_ALLOWING_NEW_PRODUCTS: BrandVerificationStatus[] = [
  BrandVerificationStatus.SUBMITTED,
  BrandVerificationStatus.VERIFIED,
];

export const assertBusinessDetailsProvided = async (brandId: string): Promise<void> => {
  const status = await brandComplianceRepository.findVerificationStatus(brandId);
  if (!status || !STATUSES_ALLOWING_NEW_PRODUCTS.includes(status)) {
    throw productErrors.businessDetailsRequired();
  }
};

export const requireOwnedProduct = async (
  productId: string,
  brandId: string,
): Promise<ProductRecord> => {
  const product = await productRepository.findById(productId);
  if (!product || product.brandId !== brandId || product.deletedAt) {
    throw productErrors.notFound();
  }
  return product;
};
