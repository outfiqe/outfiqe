import type { Prisma } from "#generated/prisma/client.js";
import type {
  CreatorStatus,
  MuseApplicationMethod,
  MuseApplicationStatus,
  MuseSocialPlatform,
  UserRole,
} from "#generated/prisma/enums.js";

import type {
  MUSE_APPLY_BLOCK_REASON,
  REVIEW_DETAIL_INCLUDE,
  REVIEW_ROW_SELECT,
} from "./muse-application.constants.js";
import type { MuseEligibilitySnapshot } from "./muse-eligibility.schemas.js";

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
  eligibilitySnapshot: MuseEligibilitySnapshot;
  requiresInvite: boolean;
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

export type ReviewApplicantSummary = {
  id: string;
  name: string;
  handle: string;
  avatarUrl: string | null;
};

export type MuseApplicationReviewRow = {
  id: string;
  status: MuseApplicationStatus;
  method: MuseApplicationMethod;
  submittedAt: Date;
  applicant: ReviewApplicantSummary;
  socialPlatform: MuseSocialPlatform | null;
  socialHandle: string | null;
  photoCount: number;
  hasReusedPhotos: boolean;
};

export type MuseApplicationReviewPage = {
  applications: MuseApplicationReviewRow[];
  nextCursor: string | null;
};

export type ReviewActor = {
  id: string;
  name: string;
};

export type ReusedPhotoMatch = {
  imageId: string;
  otherApplications: { id: string; applicantName: string; status: MuseApplicationStatus }[];
};

export type MuseApplicationReviewDetail = {
  id: string;
  status: MuseApplicationStatus;
  method: MuseApplicationMethod;
  applicant: ReviewApplicantSummary & {
    email: string;
    createdAt: Date;
    emailVerified: boolean;
  };
  introduction: string;
  whyMuse: string;
  styleInterests: string[];
  contentExperience: string | null;
  preferredChannel: string | null;
  socialProfile: {
    platform: MuseSocialPlatform;
    handle: string;
    profileUrl: string;
  } | null;
  images: PublicMuseApplicationImage[];
  consents: {
    termsVersion: string;
    termsAcceptedAt: Date;
    consentAccuracyAt: Date;
    consentContentRightsAt: Date;
    consentReviewProcessingAt: Date;
    marketingOptIn: boolean;
    marketingOptInAt: Date | null;
  };
  submittedAt: Date;
  decidedAt: Date | null;
  decidedBy: ReviewActor | null;
  decisionReason: string | null;
  moreInfoRequest: string | null;
  reapplyAllowedAt: Date | null;
  events: {
    id: string;
    fromStatus: MuseApplicationStatus | null;
    toStatus: MuseApplicationStatus;
    note: string | null;
    createdAt: Date;
    actor: ReviewActor | null;
  }[];
  notes: MuseApplicationReviewNote[];
  previousApplications: PreviousApplicationSummary[];
  reusedPhotos: ReusedPhotoMatch[];
  eligibilitySnapshot: MuseEligibilitySnapshot | null;
};

export type MuseApplicationReviewNote = {
  id: string;
  body: string;
  createdAt: Date;
  author: ReviewActor;
};

export type ReviewTransitionRule = {
  allowedFrom: readonly MuseApplicationStatus[];
  toStatus: MuseApplicationStatus;
};

export type ReviewTransitionInput = {
  applicationId: string;
  actorId: string;
  rule: ReviewTransitionRule;
  applicationChanges?: Prisma.MuseApplicationUncheckedUpdateManyInput;
  guard?: { where: Prisma.MuseApplicationWhereInput; failure: () => Error };
  eventNote?: string;
  applyUserChanges?: (
    tx: Prisma.TransactionClient,
    applicant: { id: string; role: UserRole; isCreator: boolean; creatorStatus: CreatorStatus },
  ) => Promise<void>;
};

export type MuseApplicationReviewRowRecord = Prisma.MuseApplicationGetPayload<{
  select: typeof REVIEW_ROW_SELECT;
}>;

export type MuseApplicationReviewDetailRecord = Prisma.MuseApplicationGetPayload<{
  include: typeof REVIEW_DETAIL_INCLUDE;
}>;

export type ReusedPhotoRow = {
  image_id: string;
  other_application_id: string;
  other_applicant_name: string;
  other_status: MuseApplicationStatus;
};

export type PreviousApplicationSummary = {
  id: string;
  status: MuseApplicationStatus;
  submittedAt: Date;
  decidedAt: Date | null;
};

export type RejectMuseApplicationInput = {
  applicationId: string;
  actorId: string;
  reason: string;
  decidedAt: Date;
  reapplyAllowedAt: Date;
};
