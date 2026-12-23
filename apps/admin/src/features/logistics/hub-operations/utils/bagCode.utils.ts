import {
  BAG_TAG_CODE_LENGTH,
  isCrockfordCode,
  normalizeTypedCode,
  PICKUP_CODE_LENGTH,
} from "@outfiqe/utils";

export const BAG_CODE_KIND = {
  STICKER: "sticker",
  PICKUP: "pickup",
  UNKNOWN: "unknown",
} as const;

export type BagCodeKind = (typeof BAG_CODE_KIND)[keyof typeof BAG_CODE_KIND];

export const readBagCode = (rawCode: string): { code: string; kind: BagCodeKind } => {
  const code = normalizeTypedCode(rawCode);
  if (isCrockfordCode(code, BAG_TAG_CODE_LENGTH)) return { code, kind: BAG_CODE_KIND.STICKER };
  if (isCrockfordCode(code, PICKUP_CODE_LENGTH)) return { code, kind: BAG_CODE_KIND.PICKUP };
  return { code, kind: BAG_CODE_KIND.UNKNOWN };
};
