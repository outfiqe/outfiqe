import { prisma } from "#db/prisma.js";
import { type PolicyDocumentType, PolicyVersionStatus } from "#generated/prisma/enums.js";
import { buildCursorPage, NEXT_PAGE_PROBE_ROWS } from "#lib/pagination.utils.js";

import { FIRST_VERSION_NUMBER, NEXT_VERSION_STEP } from "./policy.constants.js";
import type { CreateDraftBody, UpdateDraftBody, VersionHistoryQuery } from "./policy.schemas.js";
import type {
  AdminPolicyVersion,
  AdminPolicyVersionSummary,
  PublicPolicyVersion,
  PublicPolicyVersionSummary,
  PublishedVersionSummary,
  VersionNumberPage,
} from "./policy.types.js";

const publicSummarySelect = {
  id: true,
  documentType: true,
  versionNumber: true,
  title: true,
  changeSummary: true,
  requiresReacceptance: true,
  effectiveAt: true,
  publishedAt: true,
} as const;

const publicDetailSelect = { ...publicSummarySelect, body: true } as const;

const adminSummarySelect = {
  ...publicSummarySelect,
  status: true,
  createdById: true,
  publishedById: true,
  createdAt: true,
  updatedAt: true,
} as const;

const adminDetailSelect = { ...adminSummarySelect, body: true } as const;

const toVersionNumberPage = <Version extends { versionNumber: number }>(
  rows: Version[],
  limit: number,
): VersionNumberPage<Version> => {
  const { items: versions, nextCursor } = buildCursorPage(rows, limit, (row) =>
    String(row.versionNumber),
  );
  return { versions, nextCursor: nextCursor === null ? null : Number(nextCursor) };
};

export const policyRepository = {
  async listPublishedSummaries(
    documentTypes: PolicyDocumentType[],
  ): Promise<PublishedVersionSummary[]> {
    const rows = await prisma.policyVersion.findMany({
      where: { status: PolicyVersionStatus.PUBLISHED, documentType: { in: documentTypes } },
      select: {
        id: true,
        documentType: true,
        versionNumber: true,
        title: true,
        effectiveAt: true,
        requiresReacceptance: true,
      },
    });
    return rows.flatMap(({ effectiveAt, ...version }) =>
      effectiveAt ? [{ ...version, effectiveAt }] : [],
    );
  },

  listCurrentVersions(now: Date): Promise<PublicPolicyVersionSummary[]> {
    return prisma.policyVersion.findMany({
      where: { status: PolicyVersionStatus.PUBLISHED, effectiveAt: { lte: now } },
      distinct: ["documentType"],
      orderBy: [{ documentType: "asc" }, { versionNumber: "desc" }],
      select: publicSummarySelect,
    });
  },

  findCurrentVersion(
    documentType: PolicyDocumentType,
    now: Date,
  ): Promise<PublicPolicyVersion | null> {
    return prisma.policyVersion.findFirst({
      where: { documentType, status: PolicyVersionStatus.PUBLISHED, effectiveAt: { lte: now } },
      orderBy: { versionNumber: "desc" },
      select: publicDetailSelect,
    });
  },

  findPublishedVersion(
    documentType: PolicyDocumentType,
    versionNumber: number,
  ): Promise<PublicPolicyVersion | null> {
    return prisma.policyVersion.findFirst({
      where: { documentType, versionNumber, status: PolicyVersionStatus.PUBLISHED },
      select: publicDetailSelect,
    });
  },

  async listPublishedHistory(
    documentType: PolicyDocumentType,
    { cursor, limit }: VersionHistoryQuery,
  ): Promise<VersionNumberPage<PublicPolicyVersionSummary>> {
    const rows = await prisma.policyVersion.findMany({
      where: {
        documentType,
        status: PolicyVersionStatus.PUBLISHED,
        ...(cursor ? { versionNumber: { lt: cursor } } : {}),
      },
      orderBy: { versionNumber: "desc" },
      take: limit + NEXT_PAGE_PROBE_ROWS,
      select: publicSummarySelect,
    });
    return toVersionNumberPage(rows, limit);
  },

  async listAllVersions(
    documentType: PolicyDocumentType,
    { cursor, limit }: VersionHistoryQuery,
  ): Promise<VersionNumberPage<AdminPolicyVersionSummary>> {
    const rows = await prisma.policyVersion.findMany({
      where: { documentType, ...(cursor ? { versionNumber: { lt: cursor } } : {}) },
      orderBy: { versionNumber: "desc" },
      take: limit + NEXT_PAGE_PROBE_ROWS,
      select: adminSummarySelect,
    });
    return toVersionNumberPage(rows, limit);
  },

  findById(versionId: string): Promise<AdminPolicyVersion | null> {
    return prisma.policyVersion.findUnique({ where: { id: versionId }, select: adminDetailSelect });
  },

  async createDraft(
    documentType: PolicyDocumentType,
    draft: CreateDraftBody,
    createdById: string,
  ): Promise<AdminPolicyVersion> {
    const { _max: highest } = await prisma.policyVersion.aggregate({
      where: { documentType },
      _max: { versionNumber: true },
    });
    const versionNumber = highest.versionNumber
      ? highest.versionNumber + NEXT_VERSION_STEP
      : FIRST_VERSION_NUMBER;

    return prisma.policyVersion.create({
      data: { ...draft, documentType, versionNumber, createdById },
      select: adminDetailSelect,
    });
  },

  async updateDraft(versionId: string, changes: UpdateDraftBody): Promise<boolean> {
    const { count } = await prisma.policyVersion.updateMany({
      where: { id: versionId, status: PolicyVersionStatus.DRAFT },
      data: changes,
    });
    return count > 0;
  },

  async deleteDraft(versionId: string): Promise<boolean> {
    const { count } = await prisma.policyVersion.deleteMany({
      where: { id: versionId, status: PolicyVersionStatus.DRAFT },
    });
    return count > 0;
  },

  async publishDraft(
    versionId: string,
    publication: { effectiveAt: Date; publishedAt: Date; publishedById: string },
  ): Promise<boolean> {
    const { count } = await prisma.policyVersion.updateMany({
      where: { id: versionId, status: PolicyVersionStatus.DRAFT },
      data: { ...publication, status: PolicyVersionStatus.PUBLISHED },
    });
    return count > 0;
  },
};
