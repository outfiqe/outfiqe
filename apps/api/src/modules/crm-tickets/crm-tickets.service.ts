import { HTTP_STATUS } from "#constants/http.constants.js";
import { DomainEvents, eventBus } from "#events/event-bus.js";
import type { CrmTicketStatus } from "#generated/prisma/enums.js";
import { applyCrmCounterDelta } from "#lib/crm-counters.js";
import { buildCursorPage } from "#lib/pagination.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { crmRelationshipsService } from "#modules/crm-relationships/crm-relationships.service.js";

import { ALLOWED_TICKET_TRANSITIONS } from "./crm-tickets.constants.js";
import { crmTicketsRepository } from "./crm-tickets.repository.js";
import type {
  CreateTicketInput,
  TicketCommentRecord,
  TicketListFilters,
  TicketPage,
  TicketRecord,
  TicketScopeFilters,
  TicketSubjectRef,
  TicketWithComments,
} from "./crm-tickets.types.js";

type TenantOrganization = { id: string; linkedBrandId: string | null };

const requireValidSubject = async (
  organization: TenantOrganization,
  subject: TicketSubjectRef,
): Promise<void> => {
  const belongs =
    subject.subjectType === "partner"
      ? await crmRelationshipsService.isPartner(organization, subject.subjectId)
      : await crmRelationshipsService.isCustomer(organization, subject.subjectId);
  if (!belongs) {
    throw new AppError(
      "SUBJECT_NOT_FOUND",
      "That subject isn't in this CRM.",
      HTTP_STATUS.NOT_FOUND,
    );
  }
};

const requireMembership = async (
  organizationId: string,
  membershipId: string,
): Promise<{ id: string; userId: string }> => {
  const membership = await crmTicketsRepository.findMembershipWithUser(
    organizationId,
    membershipId,
  );
  if (!membership) {
    throw new AppError(
      "MEMBERSHIP_NOT_FOUND",
      "That teammate isn't a member of this organization.",
      HTTP_STATUS.BAD_REQUEST,
    );
  }
  return membership;
};

const emitAssignment = async (
  organizationId: string,
  ticket: TicketRecord,
  assigneeUserId: string,
  assignedByUserId: string | null,
): Promise<void> => {
  await eventBus.publish(DomainEvents.CRM_ITEM_ASSIGNED, {
    organizationId,
    itemKind: "ticket",
    itemId: ticket.id,
    title: ticket.title,
    assigneeUserId,
    assignedByUserId,
  });
};

export const crmTicketsService = {
  async createTicket(
    organization: TenantOrganization,
    input: Omit<CreateTicketInput, "organizationId">,
    actorUserId: string | null,
  ): Promise<TicketRecord> {
    await requireValidSubject(organization, input.subject);

    let assigneeUserId: string | null = null;
    if (input.assigneeMembershipId) {
      assigneeUserId = (await requireMembership(organization.id, input.assigneeMembershipId))
        .userId;
    }

    const ticket = await crmTicketsRepository.createTicket({
      ...input,
      organizationId: organization.id,
    });
    await applyCrmCounterDelta(organization.id, "ticketCount", 1);

    await eventBus.publish(DomainEvents.CRM_TICKET_CREATED, {
      organizationId: organization.id,
      ticketId: ticket.id,
      title: ticket.title,
      assigneeUserId,
      createdByUserId: actorUserId,
    });
    if (assigneeUserId) await emitAssignment(organization.id, ticket, assigneeUserId, actorUserId);
    return ticket;
  },

  async listTickets(
    organizationId: string,
    filters: TicketListFilters,
    page: { cursor?: string; limit: number },
  ): Promise<TicketPage> {
    const rows = await crmTicketsRepository.listTickets(organizationId, filters, page);
    const { items, nextCursor } = buildCursorPage(rows, page.limit, (ticket) => ticket.id);
    return { tickets: items, nextCursor };
  },

  async countTickets(
    organizationId: string,
    filters: TicketScopeFilters,
  ): Promise<Record<CrmTicketStatus, number>> {
    return crmTicketsRepository.countTicketsByStatus(organizationId, filters);
  },

  async getTicket(organizationId: string, ticketId: string): Promise<TicketWithComments> {
    const ticket = await crmTicketsRepository.findTicket(organizationId, ticketId);
    if (!ticket) throw new AppError("TICKET_NOT_FOUND", "Ticket not found.", HTTP_STATUS.NOT_FOUND);
    return ticket;
  },

  async changeStatus(
    organizationId: string,
    ticketId: string,
    toStatus: CrmTicketStatus,
  ): Promise<TicketWithComments> {
    const ticket = await this.getTicket(organizationId, ticketId);
    if (ticket.status === toStatus) return ticket;

    if (!ALLOWED_TICKET_TRANSITIONS[ticket.status].includes(toStatus)) {
      throw new AppError(
        "INVALID_TICKET_TRANSITION",
        `A ${ticket.status} ticket can't move to ${toStatus}.`,
        HTTP_STATUS.CONFLICT,
      );
    }

    const moved = await crmTicketsRepository.transitionStatus(
      organizationId,
      ticketId,
      ticket.status,
      toStatus,
    );
    if (!moved) {
      throw new AppError(
        "TICKET_STATUS_CHANGED",
        "This ticket's status changed under you — reload and try again.",
        HTTP_STATUS.CONFLICT,
      );
    }

    return this.getTicket(organizationId, ticketId);
  },

  async assign(
    organization: TenantOrganization,
    ticketId: string,
    assigneeMembershipId: string | null,
    actorUserId: string | null,
  ): Promise<TicketRecord> {
    await this.getTicket(organization.id, ticketId);

    let assigneeUserId: string | null = null;
    if (assigneeMembershipId) {
      assigneeUserId = (await requireMembership(organization.id, assigneeMembershipId)).userId;
    }

    const ticket = await crmTicketsRepository.assignTicket(
      organization.id,
      ticketId,
      assigneeMembershipId,
    );

    if (assigneeUserId) await emitAssignment(organization.id, ticket, assigneeUserId, actorUserId);
    return ticket;
  },

  async addComment(
    organizationId: string,
    ticketId: string,
    authorMembershipId: string | null,
    body: string,
  ): Promise<TicketCommentRecord> {
    await this.getTicket(organizationId, ticketId);
    return crmTicketsRepository.addComment(ticketId, authorMembershipId, body);
  },
};
