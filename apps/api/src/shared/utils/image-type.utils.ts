import {
  detectImageSignatureFormat,
  IMAGE_SIGNATURE_FORMAT,
  type ImageSignatureFormat,
} from "@outfiqe/image-pipeline";

export const IMAGE_MIME_TYPE = {
  JPEG: "image/jpeg",
  PNG: "image/png",
  WEBP: "image/webp",
} as const;

export type ImageMimeType = (typeof IMAGE_MIME_TYPE)[keyof typeof IMAGE_MIME_TYPE];

export const ALLOWED_IMAGE_MIME_TYPES: ReadonlySet<string> = new Set(
  Object.values(IMAGE_MIME_TYPE),
);

const IMAGE_MIME_TYPE_BY_SIGNATURE_FORMAT = new Map<ImageSignatureFormat, ImageMimeType>([
  [IMAGE_SIGNATURE_FORMAT.JPEG, IMAGE_MIME_TYPE.JPEG],
  [IMAGE_SIGNATURE_FORMAT.PNG, IMAGE_MIME_TYPE.PNG],
  [IMAGE_SIGNATURE_FORMAT.WEBP, IMAGE_MIME_TYPE.WEBP],
]);

const EXTENSION_BY_IMAGE_MIME_TYPE = new Map<string, string>([
  [IMAGE_MIME_TYPE.JPEG, ".jpg"],
  [IMAGE_MIME_TYPE.PNG, ".png"],
  [IMAGE_MIME_TYPE.WEBP, ".webp"],
]);

export const detectImageMimeType = (buffer: Buffer): ImageMimeType | null => {
  const signatureFormat = detectImageSignatureFormat(buffer);
  if (!signatureFormat) return null;
  return IMAGE_MIME_TYPE_BY_SIGNATURE_FORMAT.get(signatureFormat) ?? null;
};

export const imageExtensionForMimeType = (mimeType: string): string =>
  EXTENSION_BY_IMAGE_MIME_TYPE.get(mimeType) ?? "";
