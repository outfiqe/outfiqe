import type { PlatformSettingDefinition } from "./platform-settings.types.js";

const OUTFIT_BUILD_GROUP = "Outfit Build";
const CHAT_GROUP = "Chat";
const MUSE_ELIGIBILITY_GROUP = "Muse Eligibility";

export const PLATFORM_SETTING_REGISTRY = {
  "outfit.maxItemsPerBoard": {
    label: "Items per board",
    description: "The most products one build can hold across all of its slots.",
    group: OUTFIT_BUILD_GROUP,
    defaultValue: 7,
    minimum: 1,
    maximum: 30,
  },
  "outfit.minItemsToLock": {
    label: "Items needed to lock",
    description: "How many products a build needs before its owner can lock it.",
    group: OUTFIT_BUILD_GROUP,
    defaultValue: 2,
    minimum: 1,
    maximum: 30,
  },
  "outfit.maxEditorsPerBoard": {
    label: "Editors per board",
    description: "The most people who can edit one build, including its owner.",
    group: OUTFIT_BUILD_GROUP,
    defaultValue: 5,
    minimum: 1,
    maximum: 5,
  },
  "outfit.maxBoardsPerChat": {
    label: "Builds per chat",
    description: "The most builds that can be started inside one chat.",
    group: OUTFIT_BUILD_GROUP,
    defaultValue: 20,
    minimum: 1,
    maximum: 100,
  },
  "outfit.maxPhotosPerMember": {
    label: "Photos per person",
    description: "The most photos one person can add to a single build.",
    group: OUTFIT_BUILD_GROUP,
    defaultValue: 5,
    minimum: 0,
    maximum: 30,
  },
  "outfit.maxPhotosPerBoard": {
    label: "Photos per board",
    description: "The most photos one build can hold in total.",
    group: OUTFIT_BUILD_GROUP,
    defaultValue: 15,
    minimum: 0,
    maximum: 100,
  },
  "outfit.maxCoverPhotos": {
    label: "Cover photos",
    description: "The most photos the owner can pick for a build's cover.",
    group: OUTFIT_BUILD_GROUP,
    defaultValue: 6,
    minimum: 0,
    maximum: 10,
  },
  "outfit.offerAcceptWithinDays": {
    label: "Days to answer an offer",
    description: "How long a creator has to accept or decline a brand's paid offer.",
    group: OUTFIT_BUILD_GROUP,
    defaultValue: 3,
    minimum: 1,
    maximum: 30,
  },
  "outfit.offerPostWithinDays": {
    label: "Days to post an accepted offer",
    description: "How long a creator has to post the look after accepting an offer.",
    group: OUTFIT_BUILD_GROUP,
    defaultValue: 7,
    minimum: 1,
    maximum: 60,
  },
  "outfit.offerHoldDays": {
    label: "Days a posted look must stay up",
    description: "How long the look must stay up before the offer's money goes to the creator.",
    group: OUTFIT_BUILD_GROUP,
    defaultValue: 7,
    minimum: 0,
    maximum: 60,
  },
  "outfit.offerMinAmount": {
    label: "Smallest offer (Rs.)",
    description: "The least a brand can offer a creator for posting a build.",
    group: OUTFIT_BUILD_GROUP,
    defaultValue: 500,
    minimum: 1,
    maximum: 1_000_000,
  },
  "outfit.offerMaxAmount": {
    label: "Largest offer (Rs.)",
    description: "The most a brand can offer a creator for posting a build.",
    group: OUTFIT_BUILD_GROUP,
    defaultValue: 500_000,
    minimum: 1,
    maximum: 10_000_000,
  },
  "chat.maxGroupMembers": {
    label: "People per group chat",
    description: "The most people one group chat can hold, including whoever started it.",
    group: CHAT_GROUP,
    defaultValue: 50,
    minimum: 3,
    maximum: 256,
  },
  "muse.eligibility.minFollowers": {
    label: "Followers to apply",
    description:
      "Followers a member needs to apply as a muse. Reaching this or the views target is enough.",
    group: MUSE_ELIGIBILITY_GROUP,
    defaultValue: 500,
    minimum: 1,
    maximum: 1_000_000,
  },
  "muse.eligibility.minQualifiedViews": {
    label: "Qualified views to apply",
    description:
      "Distinct signed-in viewers per look, other than the author, needed in the views window. Reaching this or the followers target is enough.",
    group: MUSE_ELIGIBILITY_GROUP,
    defaultValue: 10_000,
    minimum: 1,
    maximum: 10_000_000,
  },
  "muse.eligibility.qualifiedViewsWindowDays": {
    label: "Days counted for views",
    description: "How many recent days of views count towards the qualified views target.",
    group: MUSE_ELIGIBILITY_GROUP,
    defaultValue: 30,
    minimum: 1,
    maximum: 365,
  },
  "muse.eligibility.minAccountAgeDays": {
    label: "Account age to apply (days)",
    description: "How old an account must be before its owner can apply as a muse.",
    group: MUSE_ELIGIBILITY_GROUP,
    defaultValue: 30,
    minimum: 0,
    maximum: 365,
  },
  "muse.eligibility.minActiveWeeks": {
    label: "Active weeks to apply",
    description: "In how many different weeks a member must have posted a look.",
    group: MUSE_ELIGIBILITY_GROUP,
    defaultValue: 4,
    minimum: 1,
    maximum: 52,
  },
  "muse.eligibility.activeWeeksWindow": {
    label: "Weeks counted for activity",
    description: "How many recent weeks are looked at when counting active weeks.",
    group: MUSE_ELIGIBILITY_GROUP,
    defaultValue: 8,
    minimum: 1,
    maximum: 52,
  },
  "muse.eligibility.cleanRecordDays": {
    label: "Clean record period (days)",
    description:
      "A member with an upheld content violation inside this period can't apply as a muse.",
    group: MUSE_ELIGIBILITY_GROUP,
    defaultValue: 90,
    minimum: 1,
    maximum: 365,
  },
} as const satisfies Record<string, PlatformSettingDefinition>;

export type PlatformSettingKey = keyof typeof PLATFORM_SETTING_REGISTRY;

export type PlatformSettingValues = ReadonlyMap<PlatformSettingKey, number>;

export const isPlatformSettingKey = (key: string): key is PlatformSettingKey =>
  Object.hasOwn(PLATFORM_SETTING_REGISTRY, key);

export const PLATFORM_SETTING_KEYS: PlatformSettingKey[] =
  Object.keys(PLATFORM_SETTING_REGISTRY).filter(isPlatformSettingKey);

export const readSettingValue = (values: PlatformSettingValues, key: PlatformSettingKey): number =>
  values.get(key) ?? PLATFORM_SETTING_REGISTRY[key].defaultValue;

export const PLATFORM_SETTING_RULES: {
  message: string;
  isSatisfiedBy: (values: PlatformSettingValues) => boolean;
}[] = [
  {
    message: "Items needed to lock can't be more than the items allowed on a board.",
    isSatisfiedBy: (values) =>
      readSettingValue(values, "outfit.minItemsToLock") <=
      readSettingValue(values, "outfit.maxItemsPerBoard"),
  },
  {
    message: "Photos per person can't be more than photos per board.",
    isSatisfiedBy: (values) =>
      readSettingValue(values, "outfit.maxPhotosPerMember") <=
      readSettingValue(values, "outfit.maxPhotosPerBoard"),
  },
  {
    message: "Cover photos can't be more than photos per board.",
    isSatisfiedBy: (values) =>
      readSettingValue(values, "outfit.maxCoverPhotos") <=
      readSettingValue(values, "outfit.maxPhotosPerBoard"),
  },
  {
    message: "The smallest offer can't be more than the largest offer.",
    isSatisfiedBy: (values) =>
      readSettingValue(values, "outfit.offerMinAmount") <=
      readSettingValue(values, "outfit.offerMaxAmount"),
  },
  {
    message: "Active weeks to apply can't be more than the weeks counted for activity.",
    isSatisfiedBy: (values) =>
      readSettingValue(values, "muse.eligibility.minActiveWeeks") <=
      readSettingValue(values, "muse.eligibility.activeWeeksWindow"),
  },
];
