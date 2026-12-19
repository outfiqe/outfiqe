import { subscribeToDomainEvent } from "#events/event-bus.consumer.js";
import { DomainEvents } from "#events/event-bus.js";
import { NotificationEntityType, NotificationType } from "#generated/prisma/enums.js";

import { ApprovedAccountKind, NOTIFICATION_CONSUMER_GROUP } from "../notification.constants.js";
import { notificationRepository } from "../notification.repository.js";
import { notificationService } from "../notification.service.js";

const subscribeToCreatorApproved = (): void => {
  subscribeToDomainEvent({
    event: DomainEvents.CREATOR_APPROVED,
    groupName: NOTIFICATION_CONSUMER_GROUP,
    handler: async ({ userId }, { eventId }): Promise<void> => {
      await notificationService.notifyIndividual({
        recipientId: userId,
        type: NotificationType.ACCOUNT_APPROVED,
        sourceEventId: eventId,
        metadata: { approvedAccountKind: ApprovedAccountKind.CREATOR },
      });
    },
  });
};

const subscribeToMuseApplicationMoreInfoRequested = (): void => {
  subscribeToDomainEvent({
    event: DomainEvents.MUSE_APPLICATION_MORE_INFO_REQUESTED,
    groupName: NOTIFICATION_CONSUMER_GROUP,
    handler: async ({ userId }, { eventId }): Promise<void> => {
      await notificationService.notifyIndividual({
        recipientId: userId,
        type: NotificationType.MUSE_APPLICATION_MORE_INFO_REQUESTED,
        sourceEventId: eventId,
        metadata: {},
      });
    },
  });
};

const subscribeToMuseApplicationInvited = (): void => {
  subscribeToDomainEvent({
    event: DomainEvents.MUSE_APPLICATION_INVITED,
    groupName: NOTIFICATION_CONSUMER_GROUP,
    handler: async ({ userId }, { eventId }): Promise<void> => {
      await notificationService.notifyIndividual({
        recipientId: userId,
        type: NotificationType.MUSE_APPLICATION_INVITED,
        sourceEventId: eventId,
        metadata: {},
      });
    },
  });
};

const subscribeToMuseEligibilityReached = (): void => {
  subscribeToDomainEvent({
    event: DomainEvents.MUSE_ELIGIBILITY_REACHED,
    groupName: NOTIFICATION_CONSUMER_GROUP,
    handler: async ({ userId }, { eventId }): Promise<void> => {
      await notificationService.notifyIndividual({
        recipientId: userId,
        type: NotificationType.MUSE_ELIGIBILITY_REACHED,
        sourceEventId: eventId,
        metadata: {},
      });
    },
  });
};

const subscribeToBrandOwnerRegistered = (): void => {
  subscribeToDomainEvent({
    event: DomainEvents.BRAND_OWNER_REGISTERED,
    groupName: NOTIFICATION_CONSUMER_GROUP,
    handler: async ({ userId, brandId }, { eventId }): Promise<void> => {
      const brandName = await notificationRepository.findBrandName(brandId);

      await notificationService.notifyIndividual({
        recipientId: userId,
        type: NotificationType.ACCOUNT_APPROVED,
        sourceEventId: eventId,
        metadata: {
          approvedAccountKind: ApprovedAccountKind.BRAND,
          ...(brandName ? { brandName } : {}),
        },
      });
    },
  });
};

const subscribeToBrandApplicationSubmitted = (): void => {
  subscribeToDomainEvent({
    event: DomainEvents.BRAND_APPLICATION_SUBMITTED,
    groupName: NOTIFICATION_CONSUMER_GROUP,
    handler: async ({ applicationId, brandName }, { eventId }): Promise<void> => {
      await notificationService.notifyPlatformStaff({
        type: NotificationType.BRAND_APPLICATION_SUBMITTED,
        sourceEventId: eventId,
        entityType: NotificationEntityType.BRAND_APPLICATION,
        entityId: applicationId,
        metadata: { brandName },
      });
    },
  });
};

export const registerAccountNotificationConsumers = (): void => {
  subscribeToCreatorApproved();
  subscribeToMuseApplicationMoreInfoRequested();
  subscribeToMuseApplicationInvited();
  subscribeToMuseEligibilityReached();
  subscribeToBrandOwnerRegistered();
  subscribeToBrandApplicationSubmitted();
};
