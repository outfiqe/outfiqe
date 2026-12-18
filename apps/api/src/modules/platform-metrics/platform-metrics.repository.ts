import { startOfDay } from "date-fns/startOfDay";
import { subDays } from "date-fns/subDays";

import { TENANT_ORGANIZATION_SCOPE } from "#constants/organization.constants.js";
import { prisma, prismaRead } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import {
  BrandApplicationStatus,
  FulfilmentStatus,
  OrderRefundStatus,
  ProductStatus,
  SupportStatus,
  WithdrawRequestStatus,
} from "#generated/prisma/enums.js";

import { ACTIVE_MEMBER_WINDOW_DAYS } from "./platform-metrics.constants.js";
import type {
  PlatformActivityTrendPoint,
  PlatformAttentionCounts,
  PlatformOverview,
  TenantAccount,
  TenantMetricListFilters,
  TenantMetricListPage,
  TenantMetricRow,
  TenantSparklinePoint,
} from "./platform-metrics.types.js";

const tenantRowSelect = {
  id: true,
  name: true,
  subdomain: true,
  plan: true,
  isPlatformOrg: true,
  linkedBrandId: true,
  superAdminMembershipId: true,
  linkedBrand: { select: { name: true } },
  contactCount: true,
  dealCount: true,
  ticketCount: true,
  activityCount: true,
  lastCrmActivityAt: true,
  createdAt: true,
  subscription: { select: { status: true } },
  _count: { select: { memberships: true } },
} as const;

type TenantSelectRow = Prisma.OrganizationGetPayload<{ select: typeof tenantRowSelect }>;

const toTenantMetricRow = (row: TenantSelectRow, ownerName: string | null): TenantMetricRow => ({
  organizationId: row.id,
  name: row.name,
  subdomain: row.subdomain,
  plan: row.plan,
  subscriptionStatus: row.subscription?.status ?? null,
  isPlatformOrg: row.isPlatformOrg,
  linkedBrandId: row.linkedBrandId,
  linkedBrandName: row.linkedBrand?.name ?? null,
  ownerName,
  memberCount: row._count.memberships,
  contactCount: row.contactCount,
  dealCount: row.dealCount,
  ticketCount: row.ticketCount,
  activityCount: row.activityCount,
  lastCrmActivityAt: row.lastCrmActivityAt,
  createdAt: row.createdAt,
});

const findOwnersByMembershipId = async (rows: TenantSelectRow[]) => {
  const membershipIds = rows.flatMap(({ superAdminMembershipId }) =>
    superAdminMembershipId ? [superAdminMembershipId] : [],
  );
  const memberships = await prismaRead.membership.findMany({
    where: { id: { in: membershipIds } },
    select: { id: true, user: { select: { name: true, email: true } } },
  });
  return new Map(memberships.map(({ id, user }) => [id, user]));
};

const ownerNameFor = (
  { superAdminMembershipId }: TenantSelectRow,
  owners: Awaited<ReturnType<typeof findOwnersByMembershipId>>,
): string | null =>
  superAdminMembershipId ? (owners.get(superAdminMembershipId)?.name ?? null) : null;

const orderByFor = (
  sort: TenantMetricListFilters["sort"],
): Prisma.OrganizationOrderByWithRelationInput[] => {
  if (sort === "name") return [{ name: "asc" }];
  if (sort === "created") return [{ createdAt: "desc" }];
  if (sort === "members") return [{ memberships: { _count: "desc" } }, { name: "asc" }];
  if (sort === "contacts") return [{ contactCount: "desc" }, { name: "asc" }];
  if (sort === "deals") return [{ dealCount: "desc" }, { name: "asc" }];
  if (sort === "tickets") return [{ ticketCount: "desc" }, { name: "asc" }];
  if (sort === "activities") return [{ activityCount: "desc" }, { name: "asc" }];
  return [{ lastCrmActivityAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }];
};

export const platformMetricsRepository = {
  async listTenants(filters: TenantMetricListFilters): Promise<TenantMetricListPage> {
    const where: Prisma.OrganizationWhereInput = { ...TENANT_ORGANIZATION_SCOPE };
    if (filters.plan) where.plan = filters.plan;
    if (filters.search) {
      where.OR = [
        { name: { contains: filters.search, mode: "insensitive" } },
        { subdomain: { contains: filters.search, mode: "insensitive" } },
      ];
    }
    const skip = (filters.page - 1) * filters.pageSize;

    const [rows, total] = await Promise.all([
      prismaRead.organization.findMany({
        where,
        orderBy: orderByFor(filters.sort),
        skip,
        take: filters.pageSize,
        select: tenantRowSelect,
      }),
      prismaRead.organization.count({ where }),
    ]);

    const owners = await findOwnersByMembershipId(rows);

    return {
      items: rows.map((row) => toTenantMetricRow(row, ownerNameFor(row, owners))),
      total,
      hasMore: skip + rows.length < total,
    };
  },

  async findTenant(organizationId: string): Promise<TenantMetricRow | null> {
    const row = await prismaRead.organization.findFirst({
      where: { id: organizationId, ...TENANT_ORGANIZATION_SCOPE },
      select: tenantRowSelect,
    });
    if (!row) return null;
    const owners = await findOwnersByMembershipId([row]);
    return toTenantMetricRow(row, ownerNameFor(row, owners));
  },

  async findTenantAccount(organizationId: string): Promise<TenantAccount> {
    const [organization, pendingInviteCount] = await Promise.all([
      prismaRead.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: {
          trialEndsAt: true,
          trialStaffSeats: true,
          trialGrantedAt: true,
          trialEndedEarlyAt: true,
          superAdminMembershipId: true,
          subscription: {
            select: { seats: true, currentPeriodEnd: true, cancelAtPeriodEnd: true },
          },
        },
      }),
      prismaRead.organizationInvite.count({
        where: {
          organizationId,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
      }),
    ]);
    const {
      trialEndsAt,
      trialStaffSeats,
      trialGrantedAt,
      trialEndedEarlyAt,
      superAdminMembershipId,
      subscription,
    } = organization;
    const ownerMembership = superAdminMembershipId
      ? await prismaRead.membership.findUnique({
          where: { id: superAdminMembershipId },
          select: { user: { select: { email: true } } },
        })
      : null;

    return {
      ownerEmail: ownerMembership?.user.email ?? null,
      trialEndsAt,
      trialStaffSeats,
      trialGrantedAt,
      trialEndedEarlyAt,
      seats: subscription?.seats ?? null,
      currentPeriodEnd: subscription?.currentPeriodEnd ?? null,
      cancelAtPeriodEnd: subscription?.cancelAtPeriodEnd ?? false,
      pendingInviteCount,
    };
  },

  async attentionCounts(): Promise<PlatformAttentionCounts> {
    const [
      ordersToPack,
      productsToReview,
      brandApplications,
      refundsWaiting,
      withdrawalRequests,
      supportRequests,
    ] = await Promise.all([
      prismaRead.order.count({ where: { fulfilmentStatus: FulfilmentStatus.PLACED } }),
      prismaRead.product.count({ where: { status: ProductStatus.PENDING } }),
      prismaRead.brandApplication.count({ where: { status: BrandApplicationStatus.PENDING } }),
      prismaRead.orderRefund.count({
        where: { status: { in: [OrderRefundStatus.PENDING, OrderRefundStatus.NEEDS_MANUAL] } },
      }),
      prismaRead.withdrawRequest.count({
        where: {
          status: { in: [WithdrawRequestStatus.PENDING, WithdrawRequestStatus.UNDER_REVIEW] },
        },
      }),
      prismaRead.supportTicket.count({
        where: { status: { in: [SupportStatus.NEW, SupportStatus.OPEN] } },
      }),
    ]);

    return {
      ordersToPack,
      productsToReview,
      brandApplications,
      refundsWaiting,
      withdrawalRequests,
      supportRequests,
    };
  },

  async overview(): Promise<PlatformOverview> {
    const [byPlan, totals, totalMembers] = await Promise.all([
      prismaRead.organization.groupBy({
        by: ["plan"],
        where: TENANT_ORGANIZATION_SCOPE,
        _count: { _all: true },
      }),
      prismaRead.organization.aggregate({
        where: TENANT_ORGANIZATION_SCOPE,
        _count: { _all: true },
        _sum: {
          contactCount: true,
          dealCount: true,
          ticketCount: true,
          activityCount: true,
        },
      }),
      prismaRead.membership.count({ where: { organization: TENANT_ORGANIZATION_SCOPE } }),
    ]);

    return {
      tenantCount: totals._count._all,
      tenantsByPlan: byPlan
        .map((entry) => ({ plan: entry.plan, count: entry._count._all }))
        .sort((a, b) => b.count - a.count),
      totalContacts: totals._sum.contactCount ?? 0,
      totalDeals: totals._sum.dealCount ?? 0,
      totalTickets: totals._sum.ticketCount ?? 0,
      totalActivities: totals._sum.activityCount ?? 0,
      totalMembers,
    };
  },

  async sparkline(organizationId: string, days: number): Promise<TenantSparklinePoint[]> {
    const since = startOfDay(subDays(new Date(), days));
    const rows = await prismaRead.orgActivityRollup.findMany({
      where: { organizationId, day: { gte: since } },
      orderBy: { day: "asc" },
      select: {
        day: true,
        contactCount: true,
        dealCount: true,
        ticketCount: true,
        activityCount: true,
        activeMemberCount: true,
      },
    });

    return rows.map((row) => ({
      day: row.day.toISOString().slice(0, 10),
      contactCount: row.contactCount,
      dealCount: row.dealCount,
      ticketCount: row.ticketCount,
      activityCount: row.activityCount,
      activeMemberCount: row.activeMemberCount,
    }));
  },

  async platformActivityTrend(days: number): Promise<PlatformActivityTrendPoint[]> {
    const since = startOfDay(subDays(new Date(), days - 1));
    const rows = await prismaRead.orgActivityRollup.groupBy({
      by: ["day"],
      where: { day: { gte: since } },
      _sum: {
        activityCount: true,
        dealCount: true,
        ticketCount: true,
        contactCount: true,
      },
      orderBy: { day: "asc" },
    });

    return rows.map((row) => ({
      date: row.day.toISOString().slice(0, 10),
      activityCount: row._sum.activityCount ?? 0,
      dealCount: row._sum.dealCount ?? 0,
      ticketCount: row._sum.ticketCount ?? 0,
      contactCount: row._sum.contactCount ?? 0,
    }));
  },

  async activeMemberCountsByOrg(): Promise<Map<string, number>> {
    const since = startOfDay(subDays(new Date(), ACTIVE_MEMBER_WINDOW_DAYS));
    const rows = await prismaRead.$queryRaw<{ organization_id: string; active_members: bigint }[]>`
      SELECT organization_id, COUNT(DISTINCT author_membership_id)::bigint AS active_members
      FROM crm_activities
      WHERE occurred_at >= ${since} AND author_membership_id IS NOT NULL
      GROUP BY organization_id
    `;
    return new Map(rows.map((row) => [row.organization_id, Number(row.active_members)]));
  },

  async listOrganizationSnapshotInputs(): Promise<
    {
      id: string;
      contactCount: number;
      dealCount: number;
      ticketCount: number;
      activityCount: number;
    }[]
  > {
    return prismaRead.organization.findMany({
      where: TENANT_ORGANIZATION_SCOPE,
      select: {
        id: true,
        contactCount: true,
        dealCount: true,
        ticketCount: true,
        activityCount: true,
      },
    });
  },

  async upsertRollup(
    organizationId: string,
    day: Date,
    counts: {
      contactCount: number;
      dealCount: number;
      ticketCount: number;
      activityCount: number;
      activeMemberCount: number;
    },
  ): Promise<void> {
    await prisma.orgActivityRollup.upsert({
      where: { organizationId_day: { organizationId, day } },
      create: { organizationId, day, ...counts },
      update: counts,
    });
  },
};
