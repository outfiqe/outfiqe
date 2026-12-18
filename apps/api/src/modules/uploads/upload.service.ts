import { randomUUID } from "node:crypto";

import { HTTP_STATUS } from "#constants/http.constants.js";
import {
  detectImageMimeType,
  imageExtensionForMimeType,
  type ImageMimeType,
} from "#lib/image-type.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { imageProcessingService } from "#modules/image-processing/image-processing.service.js";
import { imageTempStorageAdapter } from "#modules/image-processing/image-processing.storage.js";
import { storage } from "#storage/storage.js";
import type { UploadedFile } from "#storage/storage.types.js";

export type PipelineUploadedFile = UploadedFile & { assetId: string };

const detectedImageTypeOrReject = (file: Express.Multer.File): ImageMimeType => {
  const detectedMimeType = detectImageMimeType(file.buffer);
  if (!detectedMimeType) {
    throw new AppError(
      "INVALID_FILE",
      "Only JPEG, PNG or WebP images are allowed.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    );
  }
  return detectedMimeType;
};

const discardStoredUpload = async (storedKey: string, tempStorageKey: string): Promise<void> => {
  await Promise.allSettled([
    storage.delete(storedKey),
    imageTempStorageAdapter.delete(tempStorageKey),
  ]);
};

const submitFileToPipeline = async (
  file: Express.Multer.File,
  ownerId: string,
): Promise<PipelineUploadedFile> => {
  const detectedMimeType = detectedImageTypeOrReject(file);
  await imageProcessingService.assertImageReadable(file.buffer);

  const stored = await storage.upload({
    buffer: file.buffer,
    originalName: file.originalname,
    mimeType: detectedMimeType,
  });
  const tempStorageKey = `${randomUUID()}${imageExtensionForMimeType(detectedMimeType)}`;

  const submitted = await imageTempStorageAdapter
    .put(tempStorageKey, file.buffer)
    .then(() =>
      imageProcessingService.submitUploadForOwner({
        ownerId,
        tempStorageKey,
        qualityTier: "standard",
        sourceUrl: stored.url,
      }),
    )
    .catch(async (submitError: unknown) => {
      await discardStoredUpload(stored.key, tempStorageKey);
      throw submitError;
    });
  const { asset, sourceUrl: assetSourceUrl } = submitted;

  const isDuplicateOfEarlierUpload = assetSourceUrl !== null && assetSourceUrl !== stored.url;
  if (!isDuplicateOfEarlierUpload) return { ...stored, assetId: asset.id };

  await storage.delete(stored.key);
  const earlierKey = storage.keyFromPublicUrl(assetSourceUrl) ?? stored.key;
  return { url: assetSourceUrl, key: earlierKey, assetId: asset.id };
};

export const uploadService = {
  async uploadFiles(files: Express.Multer.File[]): Promise<UploadedFile[]> {
    return Promise.all(
      files.map((file) =>
        storage.upload({
          buffer: file.buffer,
          originalName: file.originalname,
          mimeType: detectedImageTypeOrReject(file),
        }),
      ),
    );
  },

  async uploadFilesThroughPipeline(
    files: Express.Multer.File[],
    ownerId: string,
  ): Promise<PipelineUploadedFile[]> {
    return Promise.all(files.map((file) => submitFileToPipeline(file, ownerId)));
  },
};
