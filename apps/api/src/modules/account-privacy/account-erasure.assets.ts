import type { ImageProcessingAsset } from "#generated/prisma/client.js";
import { encodedImageVariantsSchema } from "#lib/responsive-image.utils.js";
import { resizedVariantsSchema } from "#modules/image-processing/image-processing.utils.js";
import { storage } from "#storage/storage.js";
import type { DbClient } from "#types/db.types.js";

import { queueFilesForDeletion } from "./account-erasure.files.js";

const NOTHING = 0;

type AssetStorageFields = Pick<
  ImageProcessingAsset,
  | "tempStorageKey"
  | "tempFileCleanedUp"
  | "originalStorageKey"
  | "thumbnailStorageKey"
  | "resizedVariants"
  | "encodedVariants"
>;

const NOT_USED_ELSEWHERE = {
  productImages: { none: {} },
  creatorLookImages: { none: {} },
  heroSlides: { none: {} },
  heroSlidePhoneImages: { none: {} },
  outfitPhoto: { is: null },
  collections: { none: {} },
  bannerForBrands: { none: {} },
  avatarForBrands: { none: {} },
  avatarForUsers: { none: {} },
  productReviewImages: { none: {} },
};

export const collectAssetStorageKeys = (asset: AssetStorageFields): string[] => {
  const resizedVariants = resizedVariantsSchema.safeParse(asset.resizedVariants);
  const encodedVariants = encodedImageVariantsSchema.safeParse(asset.encodedVariants);
  const storageKeys = [
    asset.tempFileCleanedUp ? null : asset.tempStorageKey,
    asset.originalStorageKey,
    asset.thumbnailStorageKey,
    ...(resizedVariants.success ? resizedVariants.data.map(({ storageKey }) => storageKey) : []),
    ...(encodedVariants.success ? encodedVariants.data.map(({ storageKey }) => storageKey) : []),
  ].filter((storageKey): storageKey is string => Boolean(storageKey));
  return [...new Set(storageKeys)];
};

export const retireImageAssets = async (
  client: DbClient,
  {
    closureRequestId,
    assetIds,
    publicUrls,
  }: { closureRequestId: string; assetIds: string[]; publicUrls: string[] },
): Promise<void> => {
  const retirableAssets =
    assetIds.length === NOTHING
      ? []
      : await client.imageProcessingAsset.findMany({
          where: { id: { in: assetIds }, ...NOT_USED_ELSEWHERE },
          select: {
            id: true,
            tempStorageKey: true,
            tempFileCleanedUp: true,
            originalStorageKey: true,
            thumbnailStorageKey: true,
            resizedVariants: true,
            encodedVariants: true,
          },
        });
  const legacyStorageKeys = publicUrls
    .map((publicUrl) => storage.keyFromPublicUrl(publicUrl))
    .filter((storageKey): storageKey is string => storageKey !== null);
  const storageKeys = [
    ...new Set([...retirableAssets.flatMap(collectAssetStorageKeys), ...legacyStorageKeys]),
  ];

  await queueFilesForDeletion(closureRequestId, storageKeys, client);
  if (retirableAssets.length > NOTHING) {
    await client.imageProcessingAsset.deleteMany({
      where: { id: { in: retirableAssets.map(({ id }) => id) } },
    });
  }
};
