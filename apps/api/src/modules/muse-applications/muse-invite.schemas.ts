import { z } from "zod";

import { SEARCH_QUERY_MAX_LENGTH } from "#constants/search.constants.js";
import { handleField } from "#lib/handle.schemas.js";

import {
  MUSE_REVIEW_LIST_DEFAULT_PAGE_SIZE,
  MUSE_REVIEW_LIST_MAX_PAGE_SIZE,
} from "./muse-application.constants.js";
import { MUSE_INVITE_NOTE_MAX_LENGTH, MUSE_INVITE_STATUS } from "./muse-invite.constants.js";

const HANDLE_PREFIX = /^@/;
const INVITE_TARGET_FIELD_COUNT = 1;

const inviteeHandleSchema = z
  .string()
  .trim()
  .transform((handle) => handle.replace(HANDLE_PREFIX, ""))
  .pipe(handleField);

export const createMuseInviteSchema = z
  .object({
    userId: z.uuid().optional(),
    handle: inviteeHandleSchema.optional(),
    note: z.string().trim().max(MUSE_INVITE_NOTE_MAX_LENGTH).optional(),
  })
  .refine(
    ({ userId, handle }) =>
      [userId, handle].filter((target) => target !== undefined).length ===
      INVITE_TARGET_FIELD_COUNT,
    { message: "Send either userId or handle.", path: ["userId"] },
  );

export const museInviteIdParamSchema = z.object({ id: z.uuid() });

const museInviteSearchField = z
  .string()
  .trim()
  .max(SEARCH_QUERY_MAX_LENGTH)
  .transform((searchText) => searchText.replace(HANDLE_PREFIX, ""))
  .optional();

export const countMuseInvitesQuerySchema = z.object({ q: museInviteSearchField });

export const listMuseInvitesQuerySchema = z.object({
  q: museInviteSearchField,
  status: z.enum(MUSE_INVITE_STATUS).optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MUSE_REVIEW_LIST_MAX_PAGE_SIZE)
    .default(MUSE_REVIEW_LIST_DEFAULT_PAGE_SIZE),
});

export type CreateMuseInviteBody = z.infer<typeof createMuseInviteSchema>;
export type MuseInviteIdParam = z.infer<typeof museInviteIdParamSchema>;
export type CountMuseInvitesQuery = z.infer<typeof countMuseInvitesQuerySchema>;
export type ListMuseInvitesQuery = z.infer<typeof listMuseInvitesQuerySchema>;
