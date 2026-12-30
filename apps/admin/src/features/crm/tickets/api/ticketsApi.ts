import { apiClient } from "@/lib/apiClient";

import {
  type Ticket,
  type TicketPage,
  ticketPageSchema,
  ticketSchema,
  type TicketStatusCounts,
  ticketStatusCountsSchema,
  type TicketStatusValue,
  type TicketTypeValue,
  type TicketWithComments,
  ticketWithCommentsSchema,
} from "./ticketsSchemas";

export type TicketScopeParams = {
  q?: string;
  assigneeMembershipId?: string;
  unassignedOnly?: "true";
  createdFrom?: string;
  createdTo?: string;
};

export const crmTicketsApi = {
  async listTickets(
    filters: TicketScopeParams & {
      status?: TicketStatusValue;
      activeOnly?: "true";
      cursor?: string;
    } = {},
  ): Promise<TicketPage> {
    const res = await apiClient.get<TicketPage>("/crm/tickets", { params: filters });
    return ticketPageSchema.parse(res.data);
  },

  async countTickets(filters: TicketScopeParams): Promise<TicketStatusCounts> {
    const res = await apiClient.get<TicketStatusCounts>("/crm/tickets/counts", { params: filters });
    return ticketStatusCountsSchema.parse(res.data);
  },

  async getTicket(ticketId: string): Promise<TicketWithComments> {
    const res = await apiClient.get<TicketWithComments>(`/crm/tickets/${ticketId}`);
    return ticketWithCommentsSchema.parse(res.data);
  },

  async createTicket(input: {
    type: TicketTypeValue;
    title: string;
    description: string;
    subjectType: "partner" | "customer";
    subjectId: string;
  }): Promise<Ticket> {
    const res = await apiClient.post<Ticket>("/crm/tickets", input);
    return ticketSchema.parse(res.data);
  },

  async changeStatus(ticketId: string, status: TicketStatusValue): Promise<TicketWithComments> {
    const res = await apiClient.patch<TicketWithComments>(`/crm/tickets/${ticketId}/status`, {
      status,
    });
    return ticketWithCommentsSchema.parse(res.data);
  },

  async assign(ticketId: string, assigneeMembershipId: string | null): Promise<Ticket> {
    const res = await apiClient.patch<Ticket>(`/crm/tickets/${ticketId}/assignee`, {
      assigneeMembershipId,
    });
    return ticketSchema.parse(res.data);
  },

  async addComment(ticketId: string, body: string): Promise<void> {
    await apiClient.post(`/crm/tickets/${ticketId}/comments`, { body });
  },
};
