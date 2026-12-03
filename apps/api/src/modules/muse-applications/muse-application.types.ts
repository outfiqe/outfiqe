import type { Prisma } from "#generated/prisma/client.js";
import type {
  MuseApplicationMethod,
  MuseApplicationStatus,
  MuseSocialPlatform,
} from "#generated/prisma/enums.js";

import type { MUSE_APPLY_BLOCK_REASON } from "./muse-application.constants.js";

export type MuseApplyBlockReason =
  (typeof MUSE_APPLY_BLOCK_REASON)[keyof typeof MUSE_APPLY_BLOCK_REASON];

export type MuseApplicationWithImages = Prisma.MuseApplicationGetPayload<{
  include: { images: { orderBy: { sortOrder: "asc" } } };
}>;

export type MuseApplicationPhotoInput = {
  imageAssetId: string;
  url: string;
  checksum: string;
};

export type MuseApplicationAnswers = {
  introduction: string;
  whyMuse: string;
  styleInterests: string[];
  contentExperience: string | null;
  preferredChannel: string | null;
};

export type MuseApplicationSocialProfileInput = {
  socialPlatform: MuseSocialPlatform;
  socialHandle: string;
  socialProfileUrl: string;
};

export type CreateMuseApplicationInput = {
  userId: string;
  method: MuseApplicationMethod;
  answers: MuseApplicationAnswers;
  socialProfile: MuseApplicationSocialProfileInput | null;
  photos: MuseApplicationPhotoInput[];
  termsVersion: string;
  marketingOptIn: boolean;
  submittedAt: Date;
};

export type ResubmitMuseApplicationInput = {
  applicationId: string;
  userId: string;
  answerChanges: Partial<MuseApplicationAnswers>;
  socialProfile: MuseApplicationSocialProfileInput | null;
  photos: MuseApplicationPhotoInput[] | null;
};

export type PublicMuseApplicationImage = {
  id: string;
  url: string;
  sortOrder: number;
};

export type PublicMuseApplication = {
  id: string;
  method: MuseApplicationMethod;
  status: MuseApplicationStatus;
  socialPlatform: MuseSocialPlatform | null;
  socialHandle: string | null;
  socialProfileUrl: string | null;
  introduction: string;
  whyMuse: string;
  styleInterests: string[];
  contentExperience: string | null;
  preferredChannel: string | null;
  termsVersion: string;
  marketingOptIn: boolean;
  submittedAt: Date;
  decidedAt: Date | null;
  decisionReason: string | null;
  moreInfoRequest: string | null;
  reapplyAllowedAt: Date | null;
  images: PublicMuseApplicationImage[];
};

export type MyMuseApplicationState = {
  application: PublicMuseApplication | null;
  canApply: boolean;
  cannotApplyReason: MuseApplyBlockReason | null;
};
