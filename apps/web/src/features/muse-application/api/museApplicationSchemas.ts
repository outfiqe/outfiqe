import { MUSE_SOCIAL_PLATFORM } from "@outfiqe/utils";
import { z } from "zod";

import {
  MUSE_APPLICATION_METHOD,
  MUSE_APPLICATION_STATUS,
  MUSE_APPLY_BLOCK_REASON,
} from "../constants/museApplication.constants";

const museApplicationImageSchema = z.object({
  id: z.string(),
  url: z.string(),
  sortOrder: z.number(),
});

export const museApplicationSchema = z.object({
  id: z.string(),
  method: z.enum(MUSE_APPLICATION_METHOD),
  status: z.enum(MUSE_APPLICATION_STATUS),
  socialPlatform: z.enum(MUSE_SOCIAL_PLATFORM).nullable(),
  socialHandle: z.string().nullable(),
  socialProfileUrl: z.string().nullable(),
  introduction: z.string(),
  whyMuse: z.string(),
  styleInterests: z.array(z.string()),
  contentExperience: z.string().nullable(),
  preferredChannel: z.string().nullable(),
  termsVersion: z.string(),
  marketingOptIn: z.boolean(),
  submittedAt: z.string(),
  decidedAt: z.string().nullable(),
  decisionReason: z.string().nullable(),
  moreInfoRequest: z.string().nullable(),
  reapplyAllowedAt: z.string().nullable(),
  images: z.array(museApplicationImageSchema),
});

export type MuseApplication = z.infer<typeof museApplicationSchema>;

export const myMuseApplicationStateSchema = z.object({
  application: museApplicationSchema.nullable(),
  canApply: z.boolean(),
  cannotApplyReason: z.enum(MUSE_APPLY_BLOCK_REASON).nullable(),
});

export type MyMuseApplicationState = z.infer<typeof myMuseApplicationStateSchema>;

export type CreateMuseApplicationBody = {
  introduction?: string;
  termsVersion: string;
  acceptsTerms: true;
  marketingOptIn?: boolean;
};

export type UpdateMuseApplicationBody = { introduction: string };

const eligibilityProgressSchema = z.object({
  current: z.number(),
  required: z.number(),
  met: z.boolean(),
});

export const museEligibilitySchema = z.object({
  isEligible: z.boolean(),
  isInvited: z.boolean(),
  inviteExpiresAt: z.string().nullable(),
  isAlreadyMuse: z.boolean(),
  audienceMet: z.boolean(),
  criteria: z.object({
    followers: eligibilityProgressSchema,
    qualifiedViews: eligibilityProgressSchema.extend({ windowDays: z.number() }),
    accountAge: z.object({
      currentDays: z.number(),
      requiredDays: z.number(),
      met: z.boolean(),
    }),
    activeWeeks: eligibilityProgressSchema.extend({ windowWeeks: z.number() }),
    cleanRecord: z.object({
      met: z.boolean(),
      restrictedUntil: z.string().nullable(),
      lastViolationAt: z.string().nullable(),
    }),
  }),
});

export type MuseEligibility = z.infer<typeof museEligibilitySchema>;
