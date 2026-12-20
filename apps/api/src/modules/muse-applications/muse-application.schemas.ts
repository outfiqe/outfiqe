import {
  MUSE_APPLICANT_NOTE_MAX_LENGTH,
  MUSE_INTERNAL_NOTE_MAX_LENGTH,
  MUSE_INTERNAL_NOTE_MIN_LENGTH,
  MUSE_REVIEW_MESSAGE_MAX_LENGTH,
  MUSE_REVIEW_MESSAGE_MIN_LENGTH,
} from "@outfiqe/utils";
import { z } from "zod";

import { MuseApplicationStatus } from "#generated/prisma/enums.js";

import {
  MUSE_REVIEW_LIST_DEFAULT_PAGE_SIZE,
  MUSE_REVIEW_LIST_MAX_PAGE_SIZE,
  MUSE_REVIEW_SEARCH_MAX_LENGTH,
} from "./muse-application.constants.js";

const MAX_TERMS_VERSION_LENGTH = 32;

const applicantNoteSchema = z.string().trim().max(MUSE_APPLICANT_NOTE_MAX_LENGTH);

export const createMuseApplicationSchema = z.object({
  introduction: applicantNoteSchema.optional(),
  termsVersion: z.string().min(1).max(MAX_TERMS_VERSION_LENGTH),
  acceptsTerms: z.literal(true),
  marketingOptIn: z.boolean().default(false),
});

export const updateMuseApplicationSchema = z.object({
  introduction: applicantNoteSchema,
});

export type CreateMuseApplicationBody = z.infer<typeof createMuseApplicationSchema>;
export type UpdateMuseApplicationBody = z.infer<typeof updateMuseApplicationSchema>;

export const museApplicationIdParamSchema = z.object({ id: z.uuid() });

export const listMuseApplicationsQuerySchema = z.object({
  status: z.enum(MuseApplicationStatus).optional(),
  q: z.string().trim().min(1).max(MUSE_REVIEW_SEARCH_MAX_LENGTH).optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MUSE_REVIEW_LIST_MAX_PAGE_SIZE)
    .default(MUSE_REVIEW_LIST_DEFAULT_PAGE_SIZE),
});

const reviewMessageSchema = z
  .string()
  .trim()
  .min(MUSE_REVIEW_MESSAGE_MIN_LENGTH)
  .max(MUSE_REVIEW_MESSAGE_MAX_LENGTH);

export const rejectMuseApplicationSchema = z.object({ reason: reviewMessageSchema });
export const requestMuseApplicationInfoSchema = z.object({ message: reviewMessageSchema });
export const addMuseApplicationNoteSchema = z.object({
  body: z.string().trim().min(MUSE_INTERNAL_NOTE_MIN_LENGTH).max(MUSE_INTERNAL_NOTE_MAX_LENGTH),
});

export type MuseApplicationIdParam = z.infer<typeof museApplicationIdParamSchema>;
export type ListMuseApplicationsQuery = z.infer<typeof listMuseApplicationsQuerySchema>;
export type RejectMuseApplicationBody = z.infer<typeof rejectMuseApplicationSchema>;
export type RequestMuseApplicationInfoBody = z.infer<typeof requestMuseApplicationInfoSchema>;
export type AddMuseApplicationNoteBody = z.infer<typeof addMuseApplicationNoteSchema>;
