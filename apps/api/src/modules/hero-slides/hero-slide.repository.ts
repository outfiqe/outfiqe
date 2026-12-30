import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import { HeroSlideStatus } from "#generated/prisma/enums.js";
import { RESPONSIVE_IMAGE_ASSET_SELECT } from "#lib/responsive-image.utils.js";

import type {
  AdminHeroSlide,
  CreateHeroSlideInput,
  HeroSlideForPublic,
  HeroSlideRecord,
  UpdateHeroSlideInput,
} from "./hero-slide.types.js";

const SLIDE_ORDER = [
  { sortOrder: "asc" },
  { createdAt: "desc" },
] satisfies Prisma.HeroSlideOrderByWithRelationInput[];

const WITH_ADMIN_PRODUCTS = {
  products: {
    orderBy: { sortOrder: "asc" },
    select: {
      product: {
        select: { id: true, name: true, price: true, brand: { select: { name: true } } },
      },
    },
  },
} satisfies Prisma.HeroSlideInclude;

type SlideWithAdminProducts = Prisma.HeroSlideGetPayload<{ include: typeof WITH_ADMIN_PRODUCTS }>;

const toAdminHeroSlide = ({ products, ...slide }: SlideWithAdminProducts): AdminHeroSlide => ({
  ...slide,
  products: products.map(({ product }) => ({ ...product, brand: product.brand.name })),
});

const toOrderedProductRows = (productIds: string[]) =>
  productIds.map((productId, sortOrder) => ({ productId, sortOrder }));

export const heroSlideRepository = {
  async create({ productIds = [], ...slide }: CreateHeroSlideInput): Promise<AdminHeroSlide> {
    const created = await prisma.heroSlide.create({
      data: { ...slide, products: { create: toOrderedProductRows(productIds) } },
      include: WITH_ADMIN_PRODUCTS,
    });
    return toAdminHeroSlide(created);
  },

  async update(
    id: string,
    { productIds, ...slide }: UpdateHeroSlideInput,
  ): Promise<AdminHeroSlide> {
    const updated = await prisma.heroSlide.update({
      where: { id },
      data: {
        ...slide,
        ...(productIds && {
          products: { deleteMany: {}, create: toOrderedProductRows(productIds) },
        }),
      },
      include: WITH_ADMIN_PRODUCTS,
    });
    return toAdminHeroSlide(updated);
  },

  async findById(id: string): Promise<HeroSlideRecord | null> {
    return prisma.heroSlide.findUnique({ where: { id } });
  },

  async listAll(): Promise<AdminHeroSlide[]> {
    const slides = await prisma.heroSlide.findMany({
      orderBy: SLIDE_ORDER,
      include: WITH_ADMIN_PRODUCTS,
    });
    return slides.map(toAdminHeroSlide);
  },

  async listPublic(): Promise<HeroSlideForPublic[]> {
    const slides = await prisma.heroSlide.findMany({
      where: { status: HeroSlideStatus.PUBLISHED },
      orderBy: SLIDE_ORDER,
      include: {
        imageAsset: { select: RESPONSIVE_IMAGE_ASSET_SELECT },
        phoneImageAsset: { select: RESPONSIVE_IMAGE_ASSET_SELECT },
        products: { orderBy: { sortOrder: "asc" }, select: { productId: true } },
      },
    });
    return slides.map(({ products, ...slide }) => ({
      ...slide,
      productIds: products.map(({ productId }) => productId),
    }));
  },
};
