import {
  BrandTagReviewPolicy,
  TagRejectionReason,
  TagReportReason,
  TagReportSource,
  TagReportStatus,
  TagReviewStatus,
} from "../src/generated/prisma/enums.js";
import { prisma } from "../src/shared/db/prisma.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const POLICY_BY_INDEX: BrandTagReviewPolicy[] = [
  BrandTagReviewPolicy.OPEN,
  BrandTagReviewPolicy.TRUSTED_ONLY,
  BrandTagReviewPolicy.APPROVAL_REQUIRED,
  BrandTagReviewPolicy.TRUSTED_ONLY,
];

const REJECTIONS: { reason: TagRejectionReason; note: string | null }[] = [
  {
    reason: TagRejectionReason.NOT_OUR_PRODUCT,
    note: "This is a reseller listing, not our piece.",
  },
  { reason: TagRejectionReason.MISREPRESENTS_PRODUCT, note: "Wrong colourway — ours is ecru." },
  { reason: TagRejectionReason.COUNTERFEIT_SUSPECTED, note: null },
  { reason: TagRejectionReason.POLICY_VIOLATION, note: "Please tag the current-season SKU." },
];

export async function seedTagReview() {
  const alreadyMixed = await prisma.creatorLookProduct.count({
    where: { reviewStatus: { not: TagReviewStatus.APPROVED } },
  });
  if (alreadyMixed > 0) return;

  const brands = await prisma.brand.findMany({
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  if (brands.length === 0) return;

  await Promise.all(
    brands.map((brand, index) =>
      prisma.brand.update({
        where: { id: brand.id },
        data: {
          tagReviewPolicy: POLICY_BY_INDEX[index % POLICY_BY_INDEX.length],
          autoApproveVerifiedBuyers: index % 3 !== 0,
        },
      }),
    ),
  );

  const creators = await prisma.user.findMany({ where: { isCreator: true }, select: { id: true } });
  if (creators.length >= 2) {
    await prisma.brandTrustedCreator.createMany({
      data: creators.slice(0, 2).map((creator) => ({
        brandId: brands[0]!.id,
        creatorId: creator.id,
      })),
      skipDuplicates: true,
    });
  }

  const tags = await prisma.creatorLookProduct.findMany({
    select: { id: true, creatorLook: { select: { creatorId: true } } },
    orderBy: { createdAt: "asc" },
  });
  if (tags.length === 0) return;

  const pendingTags = tags.slice(0, Math.min(8, tags.length));
  const rejectedTags = tags.slice(pendingTags.length, pendingTags.length + REJECTIONS.length);

  await Promise.all(
    pendingTags.map((tag, index) =>
      prisma.creatorLookProduct.update({
        where: { id: tag.id },
        data: {
          reviewStatus: TagReviewStatus.PENDING,
          approvalSource: null,
          reviewedAt: null,
          reviewedById: null,
          submittedAt: new Date(Date.now() - (index < 4 ? index * DAY_MS : (3 + index) * DAY_MS)),
        },
      }),
    ),
  );

  await Promise.all(
    rejectedTags.map((tag, index) => {
      const rejection = REJECTIONS[index % REJECTIONS.length]!;
      return prisma.creatorLookProduct.update({
        where: { id: tag.id },
        data: {
          reviewStatus: TagReviewStatus.REJECTED,
          approvalSource: null,
          rejectionReason: rejection.reason,
          rejectionNote: rejection.note,
          reviewedAt: new Date(Date.now() - (index + 1) * DAY_MS),
          submittedAt: new Date(Date.now() - (index + 3) * DAY_MS),
        },
      });
    }),
  );

  const flaggedCreatorId = rejectedTags[2]?.creatorLook.creatorId;
  if (flaggedCreatorId) {
    await prisma.user.update({
      where: { id: flaggedCreatorId },
      data: { tagCounterfeitFlagCount: 2 },
    });
  }

  const liveTag = tags[tags.length - 1];
  if (liveTag && rejectedTags[2]) {
    await prisma.tagReviewReport.createMany({
      data: [
        {
          creatorLookProductId: liveTag.id,
          source: TagReportSource.PUBLIC_REPORT,
          reason: TagReportReason.MISLEADING,
          note: "The photo is clearly a different jacket than the one linked.",
          status: TagReportStatus.OPEN,
        },
        {
          creatorLookProductId: rejectedTags[2].id,
          source: TagReportSource.BRAND_COUNTERFEIT_REJECTION,
          reason: TagReportReason.COUNTERFEIT,
          status: TagReportStatus.ACTIONED,
          resolutionNote: "Confirmed counterfeit, tag already removed by the brand.",
          reviewedAt: new Date(Date.now() - DAY_MS),
        },
      ],
    });
  }
}
