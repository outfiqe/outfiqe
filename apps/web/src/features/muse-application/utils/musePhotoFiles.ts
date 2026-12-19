import {
  ACCEPTED_PHOTO_MIME_TYPES,
  MAX_PHOTO_SIZE_BYTES,
  MAX_PHOTO_SIZE_MB,
} from "../constants/museApplication.constants";

export const buildPhotoFingerprint = ({ name, size, lastModified }: File): string =>
  `${name}:${size}:${lastModified}`;

export const findPhotoFileProblem = (file: File): string | null => {
  if (!ACCEPTED_PHOTO_MIME_TYPES.includes(file.type)) {
    return `${file.name} isn't a JPG, PNG or WebP photo.`;
  }
  if (file.size > MAX_PHOTO_SIZE_BYTES) {
    return `${file.name} is bigger than ${MAX_PHOTO_SIZE_MB} MB.`;
  }
  return null;
};
