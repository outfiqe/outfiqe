import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import { CrmTicketStatus } from "#generated/prisma/enums.js";
import { toStatusCounts } from "#lib/status-counts.utils.js";

import { NO_TICKETS_BY_STATUS, RESOLVED_TICKET_STATUSES } from "./crm-tickets.constants.js";
import type {
  CreateTicketInput,
  TicketCommentRecord,
  TicketListFilters,
  TicketRecord,
  TicketScopeFilters,
  TicketSearch,
  TicketWithComments,
} from "./crm-tickets.types.js";

const ACTIVE_TICKET_STATUSES: CrmTicketStatus[] = ["OPEN", "IN_PROGRESS"];

const ticketSelect = {
  id: true,
  organizationId: true,
  type: true,
  status: true,
  title: true,
  description: true,
  partnerCreatorId: true,
  customerUserId: true,
  assigneeMembershipId: true,
  createdByMembershipId: true,
  resolvedAt: true,
  createdAt: true,
  updatedAt: true,
  assigneeMembership: { select: { user: { select: { name: true } } } },
} as const;

const commentSelect = {
  id: true,
  ticketId: true,
  authorMembershipId: true,
  body: true,
  createdAt: true,
  authorMembership: { select: { user: { select: { name: true } } } },
} as const;

type TicketRow = {
  id: string;
  organizationId: string;
  type: TicketRecord["type"];
  status: CrmTicketStatus;
  title: string;
  description: string;
  partnerCreatorId: string | null;
  customerUserId: string | null;
  assigneeMembershipId: string | null;
  createdByMembershipId: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  assigneeMembership: { user: { name: string } } | null;
};

type CommentRow = {
  id: string;
  ticketId: string;
  authorMembershipId: string | null;
  body: string;
  createdAt: Date;
  authorMembership: { user: { name: string } } | null;
};

const toTicketRecord = (row: TicketRow): TicketRecord => ({
  id: row.id,
  organizationId: row.organizationId,
  type: row.type,
  status: row.status,
  title: row.title,
  description: row.description,
  partnerCreatorId: row.partnerCreatorId,
  customerUserId: row.customerUserId,
  assigneeMembershipId: row.assigneeMembershipId,
  assigneeName: row.assigneeMembership?.user.name ?? null,
  createdByMembershipId: row.createdByMembershipId,
  resolvedAt: row.resolvedAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const toCommentRecord = (row: CommentRow): TicketCommentRecord => ({
  id: row.id,
  ticketId: row.ticketId,
  authorMembershipId: row.authorMembershipId,
  authorName: row.authorMembership?.user.name ?? null,
  body: row.body,
  createdAt: row.createdAt.toISOString(),
});

const ticketSearchWhere = ({
  text,
  includesCustomerName,
}: TicketSearch): Prisma.CrmTicketWhereInput => {
  const textMatch = { contains: text, mode: "insensitive" } as const;
  return {
    OR: [
      { title: textMatch },
      ...(includesCustomerName ? [{ customerUser: { name: textMatch } }] : []),
    ],
  };
};

const ticketScopeWhere = (
  organizationId: string,
  filters: TicketScopeFilters,
): Prisma.CrmTicketWhereInput => ({
  organizationId,
  ...(filters.search ? ticketSearchWhere(filters.search) : {}),
  ...(filters.assigneeMembershipId ? { assigneeMembershipId: filters.assigneeMembershipId } : {}),
  ...(filters.type ? { type: filters.type } : {}),
  ...(filters.unassignedOnly ? { assigneeMembershipId: null } : {}),
  ...(filters.createdFrom || filters.createdTo
    ? { createdAt: { gte: filters.createdFrom, lte: filters.createdTo } }
    : {}),
});

export const crmTicketsRepository = {
  async createTicket(input: CreateTicketInput): Promise<TicketRecord> {
    const row = await prisma.crmTicket.create({
      data: {
        organizationId: input.organizationId,
        type: input.type,
        title: input.title,
        description: input.description,
        partnerCreatorId: input.subject.subjectType === "partner" ? input.subject.subjectId : null,
        customerUserId: input.subject.subjectType === "customer" ? input.subject.subjectId : null,
        assigneeMembershipId: input.assigneeMembershipId,
        createdByMembershipId: input.createdByMembershipId,
      },
      select: ticketSelect,
    });
    return toTicketRecord(row);
  },

  async listTickets(
    organizationId: string,
    filters: TicketListFilters,
    page: { cursor?: string; limit: number },
  ): Promise<TicketRecord[]> {
    const rows = await prisma.crmTicket.findMany({
      where: {
        ...ticketScopeWhere(organizationId, filters),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.activeOnly ? { status: { in: ACTIVE_TICKET_STATUSES } } : {}),
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }, { id: "desc" }],
      take: page.limit + 1,
      ...(page.cursor ? { cursor: { id: page.cursor }, skip: 1 } : {}),
      select: ticketSelect,
    });
    return rows.map(toTicketRecord);
  },

  async countTicketsByStatus(
    organizationId: string,
    filters: TicketScopeFilters,
  ): Promise<Record<CrmTicketStatus, number>> {
    const statusRows = await prisma.crmTicket.groupBy({
      by: ["status"],
      where: ticketScopeWhere(organizationId, filters),
      _count: { _all: true },
    });
    return toStatusCounts(NO_TICKETS_BY_STATUS, statusRows);
  },

  async findTicket(organizationId: string, ticketId: string): Promise<TicketWithComments | null> {
    const row = await prisma.crmTicket.findFirst({
      where: { id: ticketId, organizationId },
      select: {
        ...ticketSelect,
        comments: { select: commentSelect, orderBy: { createdAt: "asc" } },
      },
    });
    if (!row) return null;
    const { comments, ...ticket } = row;
    return { ...toTicketRecord(ticket), comments: comments.map(toCommentRecord) };
  },

  async transitionStatus(
    organizationId: string,
    ticketId: string,
    fromStatus: CrmTicketStatus,
    toStatus: CrmTicketStatus,
  ): Promise<boolean> {
    const result = await prisma.crmTicket.updateMany({
      where: { id: ticketId, organizationId, status: fromStatus },
      data: {
        status: toStatus,
        resolvedAt: RESOLVED_TICKET_STATUSES.includes(toStatus)
          ? new Date()
          : toStatus === CrmTicketStatus.IN_PROGRESS || toStatus === CrmTicketStatus.OPEN
            ? null
            : undefined,
      },
    });
    return result.count > 0;
  },

  async assignTicket(
    organizationId: string,
    ticketId: string,
    assigneeMembershipId: string | null,
  ): Promise<TicketRecord> {
    const row = await prisma.crmTicket.update({
      where: { id: ticketId, organizationId },
      data: { assigneeMembershipId },
      select: ticketSelect,
    });
    return toTicketRecord(row);
  },

  async addComment(
    ticketId: string,
    authorMembershipId: string | null,
    body: string,
  ): Promise<TicketCommentRecord> {
    const row = await prisma.crmTicketComment.create({
      data: { ticketId, authorMembershipId, body },
      select: commentSelect,
    });
    return toCommentRecord(row);
  },

  async findMembershipWithUser(
    organizationId: string,
    membershipId: string,
  ): Promise<{ id: string; userId: string } | null> {
    return prisma.membership.findFirst({
      where: { id: membershipId, organizationId },
      select: { id: true, userId: true },
    });
  },
};
