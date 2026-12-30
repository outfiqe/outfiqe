import type { Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";
import {
  getCrmMembership,
  getResolvedOrganization,
  hasCrmPermission,
} from "#modules/crm-access/crm-access.middleware.js";

import { CUSTOMERS_READ_PERMISSION } from "./crm-tickets.constants.js";
import type {
  AddCommentBody,
  AssignTicketBody,
  ChangeStatusBody,
  CountTicketsQuery,
  CreateTicketBody,
  ListTicketsQuery,
  TicketIdParams,
} from "./crm-tickets.schemas.js";
import { crmTicketsService } from "./crm-tickets.service.js";
import type { TicketSearch } from "./crm-tickets.types.js";

const toTicketSearch = (res: Response, searchText?: string): TicketSearch | undefined => {
  if (!searchText) return undefined;
  const includesCustomerName = hasCrmPermission(
    getResolvedOrganization(res),
    getCrmMembership(res),
    CUSTOMERS_READ_PERMISSION,
  );
  return { text: searchText, includesCustomerName };
};

export const crmTicketsController = {
  async listTickets(_req: Request, res: Response) {
    const { cursor, limit, q, ...filters } = validated.query<ListTicketsQuery>(res);
    const organization = getResolvedOrganization(res);
    const page = await crmTicketsService.listTickets(
      organization.id,
      { ...filters, search: toTicketSearch(res, q) },
      { cursor, limit },
    );
    sendSuccess(res, page, "CRM tickets.");
  },

  async countTickets(_req: Request, res: Response) {
    const { q, ...filters } = validated.query<CountTicketsQuery>(res);
    const organization = getResolvedOrganization(res);
    const counts = await crmTicketsService.countTickets(organization.id, {
      ...filters,
      search: toTicketSearch(res, q),
    });
    sendSuccess(res, counts, "CRM ticket counts.");
  },

  async createTicket(_req: Request, res: Response) {
    const body = validated.body<CreateTicketBody>(res);
    const organization = getResolvedOrganization(res);
    const membership = getCrmMembership(res);
    const principal = requireAuthPrincipal(res);

    const ticket = await crmTicketsService.createTicket(
      organization,
      {
        type: body.type,
        title: body.title,
        description: body.description,
        subject: { subjectType: body.subjectType, subjectId: body.subjectId },
        assigneeMembershipId: body.assigneeMembershipId,
        createdByMembershipId: membership.id,
      },
      principal.userId,
    );
    sendSuccess(res, ticket, "Ticket created.", HTTP_STATUS.CREATED);
  },

  async getTicket(_req: Request, res: Response) {
    const { ticketId } = validated.params<TicketIdParams>(res);
    const organization = getResolvedOrganization(res);
    sendSuccess(res, await crmTicketsService.getTicket(organization.id, ticketId), "CRM ticket.");
  },

  async changeStatus(_req: Request, res: Response) {
    const { ticketId } = validated.params<TicketIdParams>(res);
    const { status } = validated.body<ChangeStatusBody>(res);
    const organization = getResolvedOrganization(res);
    sendSuccess(
      res,
      await crmTicketsService.changeStatus(organization.id, ticketId, status),
      "Ticket status updated.",
    );
  },

  async assign(_req: Request, res: Response) {
    const { ticketId } = validated.params<TicketIdParams>(res);
    const { assigneeMembershipId } = validated.body<AssignTicketBody>(res);
    const organization = getResolvedOrganization(res);
    const principal = requireAuthPrincipal(res);
    sendSuccess(
      res,
      await crmTicketsService.assign(
        organization,
        ticketId,
        assigneeMembershipId,
        principal.userId,
      ),
      "Ticket assigned.",
    );
  },

  async addComment(_req: Request, res: Response) {
    const { ticketId } = validated.params<TicketIdParams>(res);
    const { body } = validated.body<AddCommentBody>(res);
    const organization = getResolvedOrganization(res);
    const membership = getCrmMembership(res);
    sendSuccess(
      res,
      await crmTicketsService.addComment(organization.id, ticketId, membership.id, body),
      "Comment added.",
      HTTP_STATUS.CREATED,
    );
  },
};
