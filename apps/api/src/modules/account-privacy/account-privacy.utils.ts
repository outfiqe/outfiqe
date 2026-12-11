import type { AccountClosureBlocker, AccountClosurePayoutDetailsView } from "@outfiqe/types";

import {
  AccountClosureStatus,
  AccountStatus,
  MessageKind,
  UserRole,
} from "#generated/prisma/enums.js";
import { describeSystemEvent, parseSystemEvent } from "#modules/chat/messages/message.utils.js";

import {
  CLOSURE_BLOCKERS,
  CLOSURE_PAYOUT_LINK_MAX_FAILED_ATTEMPTS,
  DATA_EXPORT_COLLECTION_LIMIT,
  DATA_EXPORT_OUTFIT_CARD_DESCRIPTION,
  DATA_EXPORT_UNKNOWN_EVENT_DESCRIPTION,
} from "./account-privacy.constants.js";

export const createCollectionCapper = (limit: number = DATA_EXPORT_COLLECTION_LIMIT) => {
  const truncatedCollections: string[] = [];

  const capCollection = <Row>(name: string, rows: Row[], rowLimit: number = limit): Row[] => {
    if (rows.length > rowLimit) truncatedCollections.push(name);
    return rows.slice(0, rowLimit);
  };

  return { capCollection, truncatedCollections };
};

export const isImmediateClosureAccount = ({
  role,
  accountStatus,
  hasBrandMembership,
}: {
  role: UserRole;
  accountStatus: AccountStatus;
  hasBrandMembership: boolean;
}): boolean =>
  role === UserRole.CUSTOMER && accountStatus === AccountStatus.ACTIVE && !hasBrandMembership;

const NOTHING_OUTSTANDING = 0;

export const toClosureBlockers = (
  outstanding: Record<AccountClosureBlocker, number>,
): AccountClosureBlocker[] =>
  CLOSURE_BLOCKERS.filter((blocker) => outstanding[blocker] > NOTHING_OUTSTANDING);

type ChatBlockRow = { blockerId: string; blockedId: string; createdAt: Date };

export const toBlockedSenderCutoffs = (blocks: ChatBlockRow[], userId: string) =>
  blocks.map(({ blockerId, blockedId, createdAt }) => ({
    senderId: blockerId === userId ? blockedId : blockerId,
    blockedAt: createdAt,
  }));

type ChatMessageRow = {
  id: string;
  kind: MessageKind;
  body: string | null;
  createdAt: Date;
  deletedAt: Date | null;
  outfitId: string | null;
  systemEvent: unknown;
  sender: { id: string; name: string; handle: string };
  attachments: { url: string; mimeType: string }[];
};

export type ExportedChatMessage =
  | { id: string; sentAt: Date; deleted: true }
  | {
      id: string;
      sentAt: Date;
      deleted: false;
      kind: MessageKind;
      sender: { isYou: boolean; name: string; handle: string };
      body: string | null;
      description: string | null;
      outfitId: string | null;
      attachments: { url: string; mimeType: string }[];
    };

const describeNonUserMessage = ({ kind, systemEvent, sender }: ChatMessageRow): string | null => {
  if (kind === MessageKind.USER) return null;
  if (kind === MessageKind.OUTFIT_CARD) return DATA_EXPORT_OUTFIT_CARD_DESCRIPTION;
  const event = parseSystemEvent(systemEvent);
  return event ? describeSystemEvent(event, sender.name) : DATA_EXPORT_UNKNOWN_EVENT_DESCRIPTION;
};

export const toExportedChatMessage = (
  message: ChatMessageRow,
  userId: string,
): ExportedChatMessage => {
  const { id, kind, body, createdAt, deletedAt, outfitId, sender, attachments } = message;
  if (deletedAt) return { id, sentAt: createdAt, deleted: true };

  return {
    id,
    sentAt: createdAt,
    deleted: false,
    kind,
    sender: { isYou: sender.id === userId, name: sender.name, handle: sender.handle },
    body,
    description: describeNonUserMessage(message),
    outfitId: kind === MessageKind.OUTFIT_CARD ? outfitId : null,
    attachments,
  };
};

export const toPayoutDetailsView = (
  {
    status,
    payoutBlockedAt,
    payoutSettledAt,
    payoutDetailLinks,
  }: {
    status: AccountClosureStatus;
    payoutBlockedAt: Date | null;
    payoutSettledAt: Date | null;
    payoutDetailLinks: { expiresAt: Date; failedAttempts: number }[];
  },
  now: Date,
): AccountClosurePayoutDetailsView => {
  const [pendingLink] = payoutDetailLinks;
  const isUsableLink =
    pendingLink !== undefined &&
    pendingLink.expiresAt > now &&
    pendingLink.failedAttempts < CLOSURE_PAYOUT_LINK_MAX_FAILED_ATTEMPTS;
  return {
    isAwaitingNewDetails:
      status === AccountClosureStatus.COMPLETED &&
      payoutBlockedAt !== null &&
      payoutSettledAt === null,
    hasActiveLink: isUsableLink,
    activeLinkExpiresAt: isUsableLink ? pendingLink.expiresAt.toISOString() : null,
  };
};
