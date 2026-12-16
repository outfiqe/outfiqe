import { prisma } from "#db/prisma.js";

export const cartRepository = {
  async getOrCreateCart(userId: string): Promise<{
    id: string;
    city: string | null;
    locationId: string | null;
    appliedCouponCode: string | null;
  }> {
    return prisma.cart.upsert({
      where: { userId },
      update: {},
      create: { userId },
      select: { id: true, city: true, locationId: true, appliedCouponCode: true },
    });
  },

  async updateLocation(
    cartId: string,
    location: { locationId: string; city: string },
  ): Promise<void> {
    await prisma.cart.update({ where: { id: cartId }, data: location });
  },

  async updateAppliedCouponCode(cartId: string, code: string | null): Promise<void> {
    await prisma.cart.update({ where: { id: cartId }, data: { appliedCouponCode: code } });
  },

  async findItemById(cartId: string, cartItemId: string) {
    return prisma.cartItem.findFirst({ where: { id: cartItemId, cartId } });
  },

  async findItemBySizeId(cartId: string, sizeId: string) {
    return prisma.cartItem.findUnique({ where: { cartId_sizeId: { cartId, sizeId } } });
  },

  async findItemsBySizeIds(cartId: string, sizeIds: string[]) {
    return prisma.cartItem.findMany({
      where: { cartId, sizeId: { in: sizeIds } },
      select: { sizeId: true, qty: true },
    });
  },

  async upsertItem(cartId: string, productId: string, sizeId: string, qty: number) {
    return prisma.cartItem.upsert({
      where: { cartId_sizeId: { cartId, sizeId } },
      update: { qty },
      create: { cartId, productId, sizeId, qty },
    });
  },

  async updateItemQty(cartId: string, cartItemId: string, qty: number): Promise<boolean> {
    const result = await prisma.cartItem.updateMany({
      where: { id: cartItemId, cartId },
      data: { qty },
    });
    return result.count > 0;
  },

  async removeItem(cartId: string, cartItemId: string): Promise<boolean> {
    const result = await prisma.cartItem.deleteMany({ where: { id: cartItemId, cartId } });
    return result.count > 0;
  },

  async clearCart(cartId: string): Promise<void> {
    await prisma.cartItem.deleteMany({ where: { cartId } });
    await prisma.cart.update({ where: { id: cartId }, data: { appliedCouponCode: null } });
  },

  async listItems(cartId: string) {
    return prisma.cartItem.findMany({
      where: { cartId },
      orderBy: { createdAt: "asc" },
      include: {
        product: {
          select: {
            name: true,
            price: true,
            imageUrl: true,
            brandId: true,
            status: true,
            deletedAt: true,
            brand: { select: { name: true, accountStatus: true, sellingHeldAt: true } },
          },
        },
        size: { select: { label: true, productId: true } },
      },
    });
  },
};
