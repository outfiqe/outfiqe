import type { BrandStaffChange } from "@outfiqe/types";

import { subscribeToDomainEvent } from "#events/event-bus.consumer.js";
import { DomainEvents } from "#events/event-bus.js";
import { NotificationEntityType, NotificationType } from "#generated/prisma/enums.js";
import { brandRepository } from "#modules/brands/brand.repository.js";
import { crmAccessRepository } from "#modules/crm-access/crm-access.repository.js";
import { userRepository } from "#modules/users/user.repository.js";

import { NOTIFICATION_CONSUMER_GROUP } from "../notification.constants.js";
import { notificationRepository } from "../notification.repository.js";
import { notificationService } from "../notification.service.js";

type BrandStaffChangeNotice = {
  organizationId: string;
  memberUserId: string;
  actorUserId: string | null;
  change: BrandStaffChange;
  roleName: string | null;
  eventId: string;
};

export const notifyBrandOwnerOfStaffChange = async ({
  organizationId,
  memberUserId,
  actorUserId,
  change,
  roleName,
  eventId,
}: BrandStaffChangeNotice): Promise<void> => {
  const organization = await crmAccessRepository.findOrganizationById(organizationId);
  if (!organization?.linkedBrandId) return;

  const [ownerUserId, member, actor] = await Promise.all([
    brandRepository.findOwnerUserId(organization.linkedBrandId),
    userRepository.findById(memberUserId),
    actorUserId ? notificationRepository.findActorSnapshot(actorUserId) : null,
  ]);
  if (!ownerUserId || !member) return;

  await notificationService.notifyIndividual({
    recipientId: ownerUserId,
    actorId: actorUserId,
    type: NotificationType.BRAND_STAFF_CHANGED,
    sourceEventId: eventId,
    entityType: NotificationEntityType.USER,
    entityId: memberUserId,
    metadata: {
      ...(actor && { actor }),
      crmMemberName: member.name,
      brandStaffChange: change,
      brandStaffRoleName: roleName,
    },
  });
};

type StaffPriceDropNotice = {
  brandId: string;
  productId: string;
  productName: string;
  actorUserId: string;
  priceBefore: number;
  priceAfter: number;
  eventId: string;
};

export const notifyBrandOwnerOfStaffPriceDrop = async ({
  brandId,
  productId,
  productName,
  actorUserId,
  priceBefore,
  priceAfter,
  eventId,
}: StaffPriceDropNotice): Promise<void> => {
  const [ownerUserId, actor] = await Promise.all([
    brandRepository.findOwnerUserId(brandId),
    notificationRepository.findActorSnapshot(actorUserId),
  ]);
  if (!ownerUserId) return;

  await notificationService.notifyIndividual({
    recipientId: ownerUserId,
    actorId: actorUserId,
    type: NotificationType.BRAND_STAFF_PRICE_DROP,
    sourceEventId: eventId,
    entityType: NotificationEntityType.PRODUCT,
    entityId: productId,
    metadata: {
      ...(actor && { actor }),
      productName,
      priceDropFrom: priceBefore,
      priceDropTo: priceAfter,
    },
  });
};

const subscribeToBrandStaffAccessChanged = (): void => {
  subscribeToDomainEvent({
    event: DomainEvents.BRAND_STAFF_ACCESS_CHANGED,
    groupName: NOTIFICATION_CONSUMER_GROUP,
    handler: async (staffAccessChange, { eventId }): Promise<void> => {
      await notifyBrandOwnerOfStaffChange({ ...staffAccessChange, eventId });
    },
  });
};

const subscribeToBrandStaffPriceDropped = (): void => {
  subscribeToDomainEvent({
    event: DomainEvents.BRAND_STAFF_PRICE_DROPPED,
    groupName: NOTIFICATION_CONSUMER_GROUP,
    handler: async (staffPriceDrop, { eventId }): Promise<void> => {
      await notifyBrandOwnerOfStaffPriceDrop({ ...staffPriceDrop, eventId });
    },
  });
};

export const registerBrandStaffNotificationConsumers = (): void => {
  subscribeToBrandStaffAccessChanged();
  subscribeToBrandStaffPriceDropped();
};
