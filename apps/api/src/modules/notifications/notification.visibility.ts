import {
  DEACTIVATED_PERSON_NAME,
  VISIBLE_PERSON_WHERE,
} from "#constants/person-visibility.constants.js";
import type { Prisma } from "#generated/prisma/client.js";
import { NotificationType } from "#generated/prisma/enums.js";

import type {
  NotificationActorSnapshot,
  NotificationMetadata,
  NotificationRecord,
} from "./notification.types.js";

const SOLE_ACTOR_COUNT = 1;

const ACTOR_CENTRED_TYPES: NotificationType[] = [
  NotificationType.LOOK_LIKED,
  NotificationType.LOOK_COMMENTED,
  NotificationType.COMMENT_REPLIED,
  NotificationType.NEW_FOLLOWER,
  NotificationType.NEW_BRAND_FOLLOWER,
  NotificationType.PRODUCT_REVIEWED,
  NotificationType.PRODUCT_TAG_SUBMITTED,
  NotificationType.OUTFIT_INVITED,
  NotificationType.OUTFIT_SHARED,
  NotificationType.OUTFIT_MADE_PUBLIC,
];

export const SHOWN_NOTIFICATION_WHERE = {
  OR: [
    { actorId: null },
    { actorCount: { gt: SOLE_ACTOR_COUNT } },
    { type: { notIn: ACTOR_CENTRED_TYPES } },
    { actor: VISIBLE_PERSON_WHERE },
  ],
} satisfies Prisma.NotificationWhereInput;

export type HiddenPerson = { id: string; handle: string };

const snapshotsIn = ({
  actor,
  recentActors,
}: NotificationMetadata): NotificationActorSnapshot[] => [
  ...(actor ? [actor] : []),
  ...(recentActors ?? []),
];

export const peopleReferencedBy = (records: NotificationRecord[]) => ({
  ids: [...new Set(records.flatMap(({ metadata }) => snapshotsIn(metadata).map(({ id }) => id)))],
  handles: [
    ...new Set(
      records.flatMap(({ metadata }) =>
        metadata.lookOwnerHandle ? [metadata.lookOwnerHandle] : [],
      ),
    ),
  ],
});

const toDeactivatedSnapshot = ({ id }: NotificationActorSnapshot): NotificationActorSnapshot => ({
  id,
  name: DEACTIVATED_PERSON_NAME,
  handle: "",
  avatarUrl: null,
  isCreator: false,
});

const pointsAtHandle = (targetPath: string | null, handles: string[]): boolean => {
  const segments = targetPath?.split(/[/?#]/) ?? [];
  return handles.some((handle) => segments.includes(handle));
};

export const redactHiddenPeople = (
  record: NotificationRecord,
  hiddenPeople: HiddenPerson[],
): NotificationRecord => {
  const hiddenIds = new Set(hiddenPeople.map(({ id }) => id));
  const hiddenHandles = hiddenPeople.map(({ handle }) => handle);
  const { actor, recentActors, lookImageUrl, lookCaption, lookOwnerHandle, ...kept } =
    record.metadata;
  const isLookHidden = lookOwnerHandle !== undefined && hiddenHandles.includes(lookOwnerHandle);
  const isActorHidden = actor !== undefined && hiddenIds.has(actor.id);
  const hasHiddenRecentActor = recentActors?.some(({ id }) => hiddenIds.has(id)) ?? false;
  if (!isLookHidden && !isActorHidden && !hasHiddenRecentActor) return record;

  const isActorCentred = ACTOR_CENTRED_TYPES.includes(record.type);
  const shownRecentActors = recentActors?.flatMap((snapshot) => {
    if (!hiddenIds.has(snapshot.id)) return [snapshot];
    return isActorCentred ? [] : [toDeactivatedSnapshot(snapshot)];
  });

  return {
    ...record,
    targetPath:
      isLookHidden || pointsAtHandle(record.targetPath, hiddenHandles) ? null : record.targetPath,
    metadata: {
      ...kept,
      ...(actor && { actor: isActorHidden ? toDeactivatedSnapshot(actor) : actor }),
      ...(shownRecentActors && { recentActors: shownRecentActors }),
      ...(!isLookHidden && { lookImageUrl, lookCaption, lookOwnerHandle }),
    },
  };
};
