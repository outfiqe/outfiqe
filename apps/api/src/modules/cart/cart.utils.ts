import { ProductStatus } from "#generated/prisma/enums.js";
import { type BrandSellingState, isBrandSellable } from "#lib/sellable-brand.utils.js";

type CartRowSellability = {
  productId: string;
  size: { productId: string };
  product: { status: ProductStatus; deletedAt: Date | null; brand: BrandSellingState };
};

export const isCartRowSellable = ({ productId, size, product }: CartRowSellability): boolean =>
  size.productId === productId &&
  product.status === ProductStatus.APPROVED &&
  product.deletedAt === null &&
  isBrandSellable(product.brand);
