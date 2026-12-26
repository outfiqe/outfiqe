import { randomUUID } from "node:crypto";

import { addMinutes } from "date-fns/addMinutes";
import { beforeEach, describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import {
  CreatorLinkType,
  CreatorStatus,
  ProductStatus,
  TagAuthorKind,
  TagReviewStatus,
} from "#generated/prisma/enums.js";
import { resolveAttribution } from "#modules/orders/order.attribution.utils.js";
import { redis } from "#redis/redis.client.js";
import { ensureProductType } from "#test/integration/product-fixtures.js";
import { uniquePhone } from "#test/integration/unique-values.js";

beforeEach(async () => {
  await redis.flushdb();
});

const createUser = (creatorStatus: CreatorStatus) =>
  prisma.user.create({
    data: {
      email: `${randomUUID()}@member.outfiqe.test`,
      name: "Tagger",
      handle: `tg-${randomUUID().slice(0, 8)}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      isCreator: creatorStatus === CreatorStatus.APPROVED,
      creatorStatus,
    },
  });

const createProduct = async () => {
  const brand = await prisma.brand.create({
    data: {
      name: `Commission Brand ${randomUUID().slice(0, 6)}`,
      contactName: "Brand Contact",
      email: `${randomUUID()}@brand.outfiqe.test`,
      phone: uniquePhone(),
      instagram: `@${randomUUID().slice(0, 8)}`,
    },
  });
  return prisma.product.create({
    data: {
      brandId: brand.id,
      name: "Commission Tee",
      price: 1500,
      productTypeId: await ensureProductType(),
      status: ProductStatus.APPROVED,
      imageUrl: `https://cdn.outfiqe.test/${randomUUID()}.jpg`,
    },
  });
};

const createApprovedMemberTag = (creatorId: string, productId: string) =>
  prisma.creatorLook.create({
    data: {
      creatorId,
      imageUrl: `https://cdn.outfiqe.test/${randomUUID()}.jpg`,
      caption: "member look",
      taggedProducts: {
        create: {
          productId,
          sizeWorn: "M",
          reviewStatus: TagReviewStatus.APPROVED,
          taggedAs: TagAuthorKind.MEMBER,
        },
      },
    },
  });

const recordTagClick = (lookId: string, productId: string, buyerId: string) =>
  prisma.creatorLookTagClick.create({
    data: {
      creatorLookId: lookId,
      productId,
      userId: buyerId,
      sessionId: randomUUID(),
      source: "FEED",
    },
  });

describe("who can earn from a tag", () => {
  it("attributes nothing to a member's approved tag, and pays the same user on a sale after they become a muse", async () => {
    const [member, buyer, product] = await Promise.all([
      createUser(CreatorStatus.NONE),
      createUser(CreatorStatus.NONE),
      createProduct(),
    ]);
    const look = await createApprovedMemberTag(member.id, product.id);

    await recordTagClick(look.id, product.id, buyer.id);
    const saleWhileMember = await resolveAttribution(buyer.id, product.id, new Date());

    await prisma.user.update({
      where: { id: member.id },
      data: { isCreator: true, creatorStatus: CreatorStatus.APPROVED },
    });
    const saleAfterApproval = await resolveAttribution(
      buyer.id,
      product.id,
      addMinutes(new Date(), 1),
    );

    expect(saleWhileMember).toBeNull();
    expect(saleAfterApproval).toMatchObject({ creatorId: member.id, referenceId: look.id });
  });

  it("attributes nothing to a member's creator link", async () => {
    const [member, buyer, product] = await Promise.all([
      createUser(CreatorStatus.NONE),
      createUser(CreatorStatus.NONE),
      createProduct(),
    ]);
    const link = await prisma.creatorLink.create({
      data: {
        creatorId: member.id,
        productId: product.id,
        token: randomUUID(),
        type: CreatorLinkType.EXTERNAL_REUSABLE,
      },
    });
    await prisma.creatorLinkClick.create({
      data: { linkId: link.id, userId: buyer.id, sessionId: randomUUID() },
    });

    expect(await resolveAttribution(buyer.id, product.id, new Date())).toBeNull();
  });
});
