"use client";

import { generateUuid, MUSE_APPLICATION_MAX_PHOTOS } from "@outfiqe/utils";
import { useEffect, useMemo, useRef, useState } from "react";

import { uploadImagesThroughPipeline } from "@/shared/api/uploadsApi";
import { getErrorMessage } from "@/shared/lib/errorMessages";

import {
  PHOTO_UPLOAD_STATUS,
  type PhotoUploadStatus,
} from "../constants/museApplication.constants";
import type { MuseDraftPhoto } from "../utils/museDraft";
import { buildPhotoFingerprint, findPhotoFileProblem } from "../utils/musePhotoFiles";

export type MusePhotoEntry = {
  clientId: string;
  fingerprint: string;
  previewUrl: string;
  status: PhotoUploadStatus;
  assetId: string | null;
  errorMessage: string | null;
};

type PendingUpload = { file: File; localPreviewUrl: string };

const EMPTY_UPLOAD_RESPONSE_MESSAGE = "The upload returned no photo.";
const TOO_MANY_PHOTOS_MESSAGE = `You can add up to ${MUSE_APPLICATION_MAX_PHOTOS} photos.`;

const toUploadedEntry = ({ assetId, url }: MuseDraftPhoto): MusePhotoEntry => ({
  clientId: generateUuid(),
  fingerprint: assetId,
  previewUrl: url,
  status: PHOTO_UPLOAD_STATUS.UPLOADED,
  assetId,
  errorMessage: null,
});

export const useMusePhotoUploads = (initialPhotos: MuseDraftPhoto[]) => {
  const [photos, setPhotos] = useState<MusePhotoEntry[]>(() => initialPhotos.map(toUploadedEntry));
  const [rejectionMessages, setRejectionMessages] = useState<string[]>([]);
  const pendingUploadsByClientId = useRef(new Map<string, PendingUpload>());

  useEffect(() => {
    const pendingUploads = pendingUploadsByClientId.current;
    return () => {
      for (const { localPreviewUrl } of pendingUploads.values()) {
        URL.revokeObjectURL(localPreviewUrl);
      }
    };
  }, []);

  const updatePhoto = (clientId: string, changes: Partial<MusePhotoEntry>) =>
    setPhotos((currentPhotos) =>
      currentPhotos.map((photo) =>
        photo.clientId === clientId ? { ...photo, ...changes } : photo,
      ),
    );

  const releasePendingUpload = (clientId: string) => {
    const pendingUpload = pendingUploadsByClientId.current.get(clientId);
    if (!pendingUpload) return;
    URL.revokeObjectURL(pendingUpload.localPreviewUrl);
    pendingUploadsByClientId.current.delete(clientId);
  };

  const uploadPhoto = async (clientId: string, file: File) => {
    updatePhoto(clientId, { status: PHOTO_UPLOAD_STATUS.UPLOADING, errorMessage: null });
    try {
      const [uploadedPhoto] = await uploadImagesThroughPipeline([file]);
      if (!uploadedPhoto) throw new Error(EMPTY_UPLOAD_RESPONSE_MESSAGE);
      updatePhoto(clientId, {
        status: PHOTO_UPLOAD_STATUS.UPLOADED,
        assetId: uploadedPhoto.imageAssetId,
        previewUrl: uploadedPhoto.url,
      });
      releasePendingUpload(clientId);
    } catch (uploadError) {
      updatePhoto(clientId, {
        status: PHOTO_UPLOAD_STATUS.FAILED,
        errorMessage: getErrorMessage(uploadError),
      });
    }
  };

  const addFiles = (files: File[]) => {
    const messages: string[] = [];
    const knownFingerprints = new Set(photos.map((photo) => photo.fingerprint));
    const newEntries: MusePhotoEntry[] = [];
    let remainingSlots = MUSE_APPLICATION_MAX_PHOTOS - photos.length;

    for (const file of files) {
      const fingerprint = buildPhotoFingerprint(file);
      const fileProblem = findPhotoFileProblem(file);
      if (fileProblem) {
        messages.push(fileProblem);
      } else if (knownFingerprints.has(fingerprint)) {
        messages.push(`${file.name} is already added.`);
      } else if (remainingSlots <= 0) {
        messages.push(TOO_MANY_PHOTOS_MESSAGE);
        break;
      } else {
        const localPreviewUrl = URL.createObjectURL(file);
        const clientId = generateUuid();
        pendingUploadsByClientId.current.set(clientId, { file, localPreviewUrl });
        knownFingerprints.add(fingerprint);
        remainingSlots -= 1;
        newEntries.push({
          clientId,
          fingerprint,
          previewUrl: localPreviewUrl,
          status: PHOTO_UPLOAD_STATUS.UPLOADING,
          assetId: null,
          errorMessage: null,
        });
      }
    }

    setRejectionMessages(messages);
    if (newEntries.length === 0) return;
    setPhotos((currentPhotos) => [...currentPhotos, ...newEntries]);
    for (const { clientId } of newEntries) {
      const pendingUpload = pendingUploadsByClientId.current.get(clientId);
      if (pendingUpload) void uploadPhoto(clientId, pendingUpload.file);
    }
  };

  const retryPhoto = (clientId: string) => {
    const pendingUpload = pendingUploadsByClientId.current.get(clientId);
    if (pendingUpload) void uploadPhoto(clientId, pendingUpload.file);
  };

  const removePhoto = (clientId: string) => {
    releasePendingUpload(clientId);
    setPhotos((currentPhotos) => currentPhotos.filter((photo) => photo.clientId !== clientId));
    setRejectionMessages([]);
  };

  const resetPhotos = () => {
    for (const clientId of [...pendingUploadsByClientId.current.keys()]) {
      releasePendingUpload(clientId);
    }
    setPhotos([]);
    setRejectionMessages([]);
  };

  const uploadedPhotos = useMemo(
    () => photos.filter((photo) => photo.status === PHOTO_UPLOAD_STATUS.UPLOADED),
    [photos],
  );
  const uploadedAssetIds = useMemo(
    () => uploadedPhotos.flatMap(({ assetId }) => (assetId ? [assetId] : [])),
    [uploadedPhotos],
  );
  const draftPhotos = useMemo(
    () =>
      uploadedPhotos.flatMap(({ assetId, previewUrl }) =>
        assetId ? [{ assetId, url: previewUrl }] : [],
      ),
    [uploadedPhotos],
  );
  const hasUploadingPhotos = photos.some((photo) => photo.status === PHOTO_UPLOAD_STATUS.UPLOADING);
  const hasFailedPhotos = photos.some((photo) => photo.status === PHOTO_UPLOAD_STATUS.FAILED);

  return {
    photos,
    uploadedPhotos,
    uploadedAssetIds,
    draftPhotos,
    hasUploadingPhotos,
    hasFailedPhotos,
    rejectionMessages,
    addFiles,
    retryPhoto,
    removePhoto,
    resetPhotos,
  };
};
