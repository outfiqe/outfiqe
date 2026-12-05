import { PostLayout } from "../src/generated/prisma/enums.js";

const SEED_PHOTO_CROP_SIZE: Record<PostLayout, { width: number; height: number }> = {
  [PostLayout.PORTRAIT]: { width: 800, height: 1000 },
  [PostLayout.SQUARE]: { width: 900, height: 900 },
  [PostLayout.TALL]: { width: 720, height: 1280 },
  [PostLayout.LANDSCAPE]: { width: 1146, height: 600 },
};

const UNSPLASH_PHOTO_URL_PREFIX = "https://images.unsplash.com/photo-";
const QUERY_STRING_PATTERN = /\?.*$/;

export const unsplashPostPhotoUrl = (photoId: string, layout: PostLayout): string =>
  cropSeedPostPhotoToLayout(`${UNSPLASH_PHOTO_URL_PREFIX}${photoId}`, layout);

export const cropSeedPostPhotoToLayout = (photoUrl: string, layout: PostLayout): string => {
  if (!photoUrl.startsWith(UNSPLASH_PHOTO_URL_PREFIX)) return photoUrl;
  const { width, height } = SEED_PHOTO_CROP_SIZE[layout];
  const photoUrlWithoutQuery = photoUrl.replace(QUERY_STRING_PATTERN, "");
  return `${photoUrlWithoutQuery}?w=${width}&h=${height}&q=80&auto=format&fit=crop`;
};
