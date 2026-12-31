import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import { HeroSlideStatus } from "#generated/prisma/enums.js";
import { RESPONSIVE_IMAGE_ASSET_SELECT } from "#lib/responsive-image.utils.js";

import type {
  CreateHeroSlideInput,
  HeroSlideForPublic,
  HeroSlideRecord,
  UpdateHeroSlideInput,
} from "./hero-slide.types.js";

const SLIDE_ORDER = [
  { sortOrder: "asc" },
  { createdAt: "desc" },
] satisfies Prisma.HeroSlideOrderByWithRelationInput[];

export const heroSlideRepository = {
  async create(input: CreateHeroSlideInput): Promise<HeroSlideRecord> {
    return prisma.heroSlide.create({ data: input });
  },

  async update(id: string, input: UpdateHeroSlideInput): Promise<HeroSlideRecord> {
    return prisma.heroSlide.update({ where: { id }, data: input });
  },

  async findById(id: string): Promise<HeroSlideRecord | null> {
    return prisma.heroSlide.findUnique({ where: { id } });
  },

  async listAll(): Promise<HeroSlideRecord[]> {
    return prisma.heroSlide.findMany({ orderBy: SLIDE_ORDER });
  },

  async listPublic(): Promise<HeroSlideForPublic[]> {
    return prisma.heroSlide.findMany({
      where: { status: HeroSlideStatus.PUBLISHED },
      orderBy: SLIDE_ORDER,
      include: {
        imageAsset: { select: RESPONSIVE_IMAGE_ASSET_SELECT },
        phoneImageAsset: { select: RESPONSIVE_IMAGE_ASSET_SELECT },
      },
    });
  },
};
