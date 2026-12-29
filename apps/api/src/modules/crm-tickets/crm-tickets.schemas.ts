import { z } from "zod";

import { SEARCH_QUERY_MAX_LENGTH } from "#constants/search.constants.js";
import { CrmTicketStatus, CrmTicketType } from "#generated/prisma/enums.js";

import {
  DEFAULT_TICKET_PAGE_SIZE,
  MAX_TICKET_PAGE_SIZE,
  TICKET_SUBJECT_TYPES,
} from "./crm-tickets.constants.js";

const ticketScopeShape = {
  q: z.string().trim().max(SEARCH_QUERY_MAX_LENGTH).optional(),
  assigneeMembershipId: z.uuid().optional(),
  type: z.enum(CrmTicketType).optional(),
  unassignedOnly: z.literal("true").optional().transform(Boolean),
  createdFrom: z.coerce.date().optional(),
  createdTo: z.coerce.date().optional(),
};

const isDateRangeOrdered = ({ createdFrom, createdTo }: { createdFrom?: Date; createdTo?: Date }) =>
  !createdFrom || !createdTo || createdFrom <= createdTo;

const DATE_RANGE_ORDER_ERROR = { message: "The start date must be on or before the end date." };

export const listTicketsQuerySchema = z
  .object({
    ...ticketScopeShape,
    status: z.enum(CrmTicketStatus).optional(),
    activeOnly: z.literal("true").optional().transform(Boolean),
    cursor: z.uuid().optional(),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(MAX_TICKET_PAGE_SIZE)
      .optional()
      .default(DEFAULT_TICKET_PAGE_SIZE),
  })
  .refine(isDateRangeOrdered, DATE_RANGE_ORDER_ERROR);

export const countTicketsQuerySchema = z
  .object(ticketScopeShape)
  .refine(isDateRangeOrdered, DATE_RANGE_ORDER_ERROR);

export const createTicketSchema = z.object({
  type: z.enum(CrmTicketType),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(8000),
  subjectType: z.enum(TICKET_SUBJECT_TYPES),
  subjectId: z.uuid(),
  assigneeMembershipId: z.uuid().nullable().optional().default(null),
});

export const ticketIdParamsSchema = z.object({ ticketId: z.uuid() });

export const changeStatusSchema = z.object({ status: z.enum(CrmTicketStatus) });

export const assignTicketSchema = z.object({
  assigneeMembershipId: z.uuid().nullable(),
});

export const addCommentSchema = z.object({
  body: z.string().trim().min(1).max(8000),
});

export type ListTicketsQuery = z.infer<typeof listTicketsQuerySchema>;
export type CountTicketsQuery = z.infer<typeof countTicketsQuerySchema>;
export type CreateTicketBody = z.infer<typeof createTicketSchema>;
export type TicketIdParams = z.infer<typeof ticketIdParamsSchema>;
export type ChangeStatusBody = z.infer<typeof changeStatusSchema>;
export type AssignTicketBody = z.infer<typeof assignTicketSchema>;
export type AddCommentBody = z.infer<typeof addCommentSchema>;
