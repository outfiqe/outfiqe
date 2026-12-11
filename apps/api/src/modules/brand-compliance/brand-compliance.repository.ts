import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import { AccountStatus, BrandVerificationStatus } from "#generated/prisma/enums.js";
import { buildCursorPage, CURSOR_ROW_SKIP, NEXT_PAGE_PROBE_ROWS } from "#lib/pagination.utils.js";

import { NOT_SUBMITTED_FILTER, RESUBMITTABLE_STATUSES } from "./brand-compliance.constants.js";
import type { ListVerificationsQuery } from "./brand-compliance.schemas.js";
import type {
  ComplianceBrand,
  ReviewedVerificationRecord,
  VerificationDetails,
  VerificationPage,
  VerificationRecord,
} from "./brand-compliance.types.js";

const verificationSelect = {
  status: true,
  legalName: true,
  businessType: true,
  registrationNumber: true,
  registrationAuthority: true,
  panNumber: true,
  isVatRegistered: true,
  vatNumber: true,
  registeredAddress: true,
  representativeName: true,
  representativeRole: true,
  representativePhone: true,
  representativeEmail: true,
  complaintContact: true,
  returnTerms: true,
  submittedAt: true,
  reviewedAt: true,
  rejectionReason: true,
} as const;

const complianceBrandSelect = {
  id: true,
  name: true,
  accountStatus: true,
  sellingHeldAt: true,
  suspendedAt: true,
  suspensionReason: true,
  suspensionExpiresAt: true,
} as const;

const clearedReview = {
  reviewedAt: null,
  reviewedById: null,
  rejectionReason: null,
  approvalNote: null,
};

const toStatusFilter = (status: ListVerificationsQuery["status"]): Prisma.BrandWhereInput => {
  if (!status) return {};
  if (status === NOT_SUBMITTED_FILTER) return { verification: { is: null } };
  return { verification: { is: { status } } };
};

type ReviewDecision = {
  status: BrandVerificationStatus;
  reviewedById: string;
  rejectionReason: string | null;
  approvalNote: string | null;
};

export const brandComplianceRepository = {
  findBrand(brandId: string): Promise<ComplianceBrand | null> {
    return prisma.brand.findUnique({ where: { id: brandId }, select: complianceBrandSelect });
  },

  findVerification(brandId: string): Promise<VerificationRecord | null> {
    return prisma.brandVerification.findUnique({
      where: { brandId },
      select: verificationSelect,
    });
  },

  async findReviewedVerification(brandId: string): Promise<ReviewedVerificationRecord | null> {
    const verification = await prisma.brandVerification.findUnique({
      where: { brandId },
      select: {
        ...verificationSelect,
        approvalNote: true,
        reviewedBy: { select: { name: true } },
      },
    });
    if (!verification) return null;
    const { reviewedBy, ...record } = verification;
    return { ...record, reviewedByName: reviewedBy?.name ?? null };
  },

  async findVerificationStatus(brandId: string): Promise<BrandVerificationStatus | null> {
    const verification = await prisma.brandVerification.findUnique({
      where: { brandId },
      select: { status: true },
    });
    return verification?.status ?? null;
  },

  async createVerification(brandId: string, details: VerificationDetails): Promise<void> {
    await prisma.brandVerification.create({ data: { ...details, brandId } });
  },

  async resubmitVerification(brandId: string, details: VerificationDetails): Promise<boolean> {
    const { count } = await prisma.brandVerification.updateMany({
      where: { brandId, status: { in: RESUBMITTABLE_STATUSES } },
      data: {
        ...details,
        ...clearedReview,
        status: BrandVerificationStatus.SUBMITTED,
        submittedAt: new Date(),
      },
    });
    return count > 0;
  },

  async updateVerifiedContacts(
    brandId: string,
    {
      representativePhone,
      representativeEmail,
      complaintContact,
      returnTerms,
    }: VerificationDetails,
  ): Promise<boolean> {
    const { count } = await prisma.brandVerification.updateMany({
      where: { brandId, status: BrandVerificationStatus.VERIFIED },
      data: { representativePhone, representativeEmail, complaintContact, returnTerms },
    });
    return count > 0;
  },

  async decideSubmittedVerification(
    brandId: string,
    submittedAt: Date,
    decision: ReviewDecision,
  ): Promise<boolean> {
    const { count } = await prisma.brandVerification.updateMany({
      where: { brandId, status: BrandVerificationStatus.SUBMITTED, submittedAt },
      data: { ...decision, reviewedAt: new Date() },
    });
    return count > 0;
  },

  async reopenVerified(brandId: string): Promise<boolean> {
    const { count } = await prisma.brandVerification.updateMany({
      where: { brandId, status: BrandVerificationStatus.VERIFIED },
      data: {
        ...clearedReview,
        status: BrandVerificationStatus.SUBMITTED,
        submittedAt: new Date(),
      },
    });
    return count > 0;
  },

  async listBrandVerifications({
    status,
    cursor,
    limit,
  }: ListVerificationsQuery): Promise<VerificationPage> {
    const rows = await prisma.brand.findMany({
      where: toStatusFilter(status),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + NEXT_PAGE_PROBE_ROWS,
      ...(cursor ? { cursor: { id: cursor }, skip: CURSOR_ROW_SKIP } : {}),
      select: {
        id: true,
        name: true,
        accountStatus: true,
        sellingHeldAt: true,
        verification: {
          select: { status: true, legalName: true, submittedAt: true, reviewedAt: true },
        },
      },
    });
    const { items, nextCursor } = buildCursorPage(rows, limit, (row) => row.id);

    return {
      brands: items.map(({ id, name, accountStatus, sellingHeldAt, verification }) => ({
        brandId: id,
        brandName: name,
        accountStatus,
        isSellingHeld: sellingHeldAt !== null,
        verificationStatus: verification?.status ?? null,
        legalName: verification?.legalName ?? null,
        submittedAt: verification?.submittedAt ?? null,
        reviewedAt: verification?.reviewedAt ?? null,
      })),
      nextCursor,
    };
  },

  async countActiveBrands(
    clearedBrandWhere: Prisma.BrandWhereInput,
  ): Promise<{ activeCount: number; notClearedCount: number; heldCount: number }> {
    const activeBrandWhere = { accountStatus: AccountStatus.ACTIVE };
    const [activeCount, notClearedCount, heldCount] = await Promise.all([
      prisma.brand.count({ where: activeBrandWhere }),
      prisma.brand.count({ where: { ...activeBrandWhere, NOT: clearedBrandWhere } }),
      prisma.brand.count({ where: { ...activeBrandWhere, sellingHeldAt: { not: null } } }),
    ]);
    return { activeCount, notClearedCount, heldCount };
  },
};
