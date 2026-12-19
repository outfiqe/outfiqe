import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import { type PolicyDocumentType, UserRole } from "#generated/prisma/enums.js";
import { buildCursorPage, CURSOR_ROW_SKIP, NEXT_PAGE_PROBE_ROWS } from "#lib/pagination.utils.js";
import type { DbClient } from "#types/db.types.js";

import {
  CREATOR_TERMS_SUBJECT_STATUSES,
  POLICY_AUDIENCE,
  type PolicyAudience,
  USER_AGREEMENT_SUBJECT_ROLES,
} from "./policy.constants.js";
import type { AdminAcceptancesQuery, OwnAcceptancesQuery } from "./policy.schemas.js";
import type {
  AcceptancePage,
  AdminAcceptanceRecord,
  NewPolicyAcceptance,
  OwnAcceptanceRecord,
} from "./policy.types.js";

const ownAcceptanceSelect = {
  id: true,
  policyVersionId: true,
  brandId: true,
  signatoryName: true,
  signatoryRole: true,
  source: true,
  acceptedAt: true,
  policyVersion: { select: { documentType: true, versionNumber: true, title: true } },
} as const;

const adminAcceptanceSelect = {
  ...ownAcceptanceSelect,
  userId: true,
  ipAddress: true,
  userAgent: true,
  user: { select: { name: true, email: true } },
  brand: { select: { name: true } },
} as const;

type OwnAcceptanceRow = Prisma.PolicyAcceptanceGetPayload<{ select: typeof ownAcceptanceSelect }>;
type AdminAcceptanceRow = Prisma.PolicyAcceptanceGetPayload<{
  select: typeof adminAcceptanceSelect;
}>;

type SubjectCounts = { subjectCount: number; acceptedCount: number };

const toOwnAcceptance = ({
  id,
  policyVersionId,
  brandId,
  signatoryName,
  signatoryRole,
  source,
  acceptedAt,
  policyVersion,
}: OwnAcceptanceRow): OwnAcceptanceRecord => ({
  id,
  versionId: policyVersionId,
  ...policyVersion,
  brandId,
  signatoryName,
  signatoryRole,
  source,
  acceptedAt,
});

const toAdminAcceptance = (row: AdminAcceptanceRow): AdminAcceptanceRecord => ({
  ...toOwnAcceptance(row),
  userId: row.userId,
  userName: row.user.name,
  userEmail: row.user.email,
  brandName: row.brand?.name ?? null,
  ipAddress: row.ipAddress,
  userAgent: row.userAgent,
});

const newestFirst: Prisma.PolicyAcceptanceOrderByWithRelationInput[] = [
  { acceptedAt: "desc" },
  { id: "desc" },
];

const countUserSubjects = async (
  subjects: Prisma.UserWhereInput,
  satisfyingVersionIds: string[],
): Promise<SubjectCounts> => {
  const [subjectCount, acceptedCount] = await Promise.all([
    prisma.user.count({ where: subjects }),
    prisma.user.count({
      where: {
        ...subjects,
        policyAcceptances: {
          some: { policyVersionId: { in: satisfyingVersionIds }, brandId: null },
        },
      },
    }),
  ]);
  return { subjectCount, acceptedCount };
};

const countBrandSubjects = async (satisfyingVersionIds: string[]): Promise<SubjectCounts> => {
  const [subjectCount, acceptedCount] = await Promise.all([
    prisma.brand.count(),
    prisma.brand.count({
      where: { policyAcceptances: { some: { policyVersionId: { in: satisfyingVersionIds } } } },
    }),
  ]);
  return { subjectCount, acceptedCount };
};

export const acceptanceRepository = {
  async findAcceptedVersionIds(
    { userId, brandId }: { userId: string; brandId: string | null },
    versionIds: string[],
  ): Promise<{ userVersionIds: Set<string>; brandVersionIds: Set<string> }> {
    const rows = await prisma.policyAcceptance.findMany({
      where: {
        policyVersionId: { in: versionIds },
        OR: [{ userId, brandId: null }, ...(brandId ? [{ brandId }] : [])],
      },
      select: { policyVersionId: true, brandId: true },
    });
    const userRows = rows.filter((row) => row.brandId === null);
    const brandRows = rows.filter((row) => row.brandId !== null);
    return {
      userVersionIds: new Set(userRows.map((row) => row.policyVersionId)),
      brandVersionIds: new Set(brandRows.map((row) => row.policyVersionId)),
    };
  },

  async hasAcceptedAnyVersionOf(
    userId: string,
    documentType: PolicyDocumentType,
    client: DbClient = prisma,
  ): Promise<boolean> {
    const acceptance = await client.policyAcceptance.findFirst({
      where: { userId, brandId: null, policyVersion: { documentType } },
      select: { id: true },
    });
    return acceptance !== null;
  },

  async createMany(acceptances: NewPolicyAcceptance[], client: DbClient = prisma): Promise<void> {
    if (acceptances.length === 0) return;
    await client.policyAcceptance.createMany({ data: acceptances, skipDuplicates: true });
  },

  async listForUser(
    userId: string,
    { cursor, limit }: OwnAcceptancesQuery,
  ): Promise<AcceptancePage<OwnAcceptanceRecord>> {
    const rows = await prisma.policyAcceptance.findMany({
      where: { userId },
      orderBy: newestFirst,
      take: limit + NEXT_PAGE_PROBE_ROWS,
      ...(cursor ? { cursor: { id: cursor }, skip: CURSOR_ROW_SKIP } : {}),
      select: ownAcceptanceSelect,
    });
    const { items, nextCursor } = buildCursorPage(rows, limit, (row) => row.id);
    return { acceptances: items.map(toOwnAcceptance), nextCursor };
  },

  async listForBrand(brandId: string, limit: number): Promise<OwnAcceptanceRecord[]> {
    const rows = await prisma.policyAcceptance.findMany({
      where: { brandId },
      orderBy: newestFirst,
      take: limit,
      select: ownAcceptanceSelect,
    });
    return rows.map(toOwnAcceptance);
  },

  async hasBrandAcceptance(brandId: string, versionIds: string[]): Promise<boolean> {
    const acceptance = await prisma.policyAcceptance.findFirst({
      where: { brandId, policyVersionId: { in: versionIds } },
      select: { id: true },
    });
    return acceptance !== null;
  },

  async listForAdmin({
    documentType,
    versionId,
    userEmail,
    brandId,
    cursor,
    limit,
  }: AdminAcceptancesQuery): Promise<AcceptancePage<AdminAcceptanceRecord>> {
    const rows = await prisma.policyAcceptance.findMany({
      where: {
        ...(documentType ? { policyVersion: { documentType } } : {}),
        ...(versionId ? { policyVersionId: versionId } : {}),
        ...(userEmail ? { user: { email: { contains: userEmail, mode: "insensitive" } } } : {}),
        ...(brandId ? { brandId } : {}),
      },
      orderBy: newestFirst,
      take: limit + NEXT_PAGE_PROBE_ROWS,
      ...(cursor ? { cursor: { id: cursor }, skip: CURSOR_ROW_SKIP } : {}),
      select: adminAcceptanceSelect,
    });
    const { items, nextCursor } = buildCursorPage(rows, limit, (row) => row.id);
    return { acceptances: items.map(toAdminAcceptance), nextCursor };
  },

  countSubjects(audience: PolicyAudience, satisfyingVersionIds: string[]): Promise<SubjectCounts> {
    switch (audience) {
      case POLICY_AUDIENCE.USER:
        return countUserSubjects(
          { role: { in: USER_AGREEMENT_SUBJECT_ROLES } },
          satisfyingVersionIds,
        );
      case POLICY_AUDIENCE.CREATOR:
        return countUserSubjects(
          { role: UserRole.CUSTOMER, creatorStatus: { in: CREATOR_TERMS_SUBJECT_STATUSES } },
          satisfyingVersionIds,
        );
      case POLICY_AUDIENCE.COMMUNITY:
        return countUserSubjects({ role: UserRole.CUSTOMER }, satisfyingVersionIds);
      case POLICY_AUDIENCE.BRAND:
        return countBrandSubjects(satisfyingVersionIds);
    }
  },
};
