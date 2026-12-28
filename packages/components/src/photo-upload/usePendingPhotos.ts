"use client";

import { getCroppedImageFile, type PixelCrop } from "@outfiqe/design-system";
import { generateUuid } from "@outfiqe/utils";
import { useEffect, useRef, useState } from "react";

import { HeicConversionError, isHeicImage, toUploadableImage } from "./heicImage";

const PHOTO_IMPORT_FAILED_MESSAGE = "Something went wrong. Please try again.";

export type PendingPhoto = {
  id: string;
  url: string;
  file: File | null;
  crop: { x: number; y: number };
  zoom: number;
  croppedAreaPixels: PixelCrop | null;
};

const toExistingPhoto = (url: string): PendingPhoto => ({
  id: url,
  url,
  file: null,
  crop: { x: 0, y: 0 },
  zoom: 1,
  croppedAreaPixels: null,
});

export const usePendingPhotos = (maxPhotos: number, initialUrls: string[] = []) => {
  const [photos, setPhotos] = useState<PendingPhoto[]>(() => initialUrls.map(toExistingPhoto));
  const [activeId, setActiveId] = useState<string | null>(() => initialUrls[0] ?? null);
  const [isImportingFile, setIsImportingFile] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const createdUrlsRef = useRef(new Set<string>());
  const isMountedRef = useRef(true);
  const hasUnmountedRef = useRef(false);

  useEffect(() => {
    const createdUrls = createdUrlsRef.current;
    isMountedRef.current = true;
    hasUnmountedRef.current = false;
    return () => {
      isMountedRef.current = false;
      queueMicrotask(() => {
        if (isMountedRef.current) return;
        hasUnmountedRef.current = true;
        createdUrls.forEach((url) => URL.revokeObjectURL(url));
        createdUrls.clear();
      });
    };
  }, []);

  const activePhoto = photos.find((photo) => photo.id === activeId) ?? null;
  const hasUnresolvedCrop = photos.some(
    (photo) => photo.file !== null && photo.croppedAreaPixels === null,
  );

  const addFile = (file: File) => {
    if (photos.length >= maxPhotos || hasUnmountedRef.current) return;
    const url = URL.createObjectURL(file);
    createdUrlsRef.current.add(url);
    const photo: PendingPhoto = {
      id: generateUuid(),
      url,
      file,
      crop: { x: 0, y: 0 },
      zoom: 1,
      croppedAreaPixels: null,
    };
    setPhotos((current) => [...current, photo]);
    setActiveId(photo.id);
  };

  const importFile = async (selectedFile: File) => {
    setImportError(null);

    if (!isHeicImage(selectedFile)) {
      addFile(selectedFile);
      return;
    }

    setIsImportingFile(true);
    try {
      addFile(await toUploadableImage(selectedFile));
    } catch (conversionFailure) {
      setImportError(
        conversionFailure instanceof HeicConversionError
          ? conversionFailure.message
          : PHOTO_IMPORT_FAILED_MESSAGE,
      );
    } finally {
      setIsImportingFile(false);
    }
  };

  const handleFileSelect = async (fileList: FileList | null) => {
    const selectedFile = fileList?.item(0);
    if (inputRef.current) inputRef.current.value = "";
    if (!selectedFile) return;

    await importFile(selectedFile);
  };

  const removePhoto = (id: string) => {
    setPhotos((current) => {
      const target = current.find((photo) => photo.id === id);
      if (target?.file) URL.revokeObjectURL(target.url);
      const next = current.filter((photo) => photo.id !== id);
      if (id === activeId) setActiveId(next[next.length - 1]?.id ?? null);
      return next;
    });
  };

  const updateActivePhoto = (
    patch: Partial<Pick<PendingPhoto, "crop" | "zoom" | "croppedAreaPixels">>,
  ) => {
    if (!activeId) return;
    setPhotos((current) =>
      current.map((photo) => (photo.id === activeId ? { ...photo, ...patch } : photo)),
    );
  };

  const reset = () => {
    photos.forEach((photo) => {
      if (photo.file) URL.revokeObjectURL(photo.url);
    });
    setPhotos([]);
    setActiveId(null);
    setImportError(null);
  };

  return {
    photos,
    activePhoto,
    hasUnresolvedCrop,
    setActiveId,
    inputRef,
    handleFileSelect,
    importFile,
    isImportingFile,
    importError,
    removePhoto,
    updateActivePhoto,
    reset,
  };
};

const isNewPhoto = (photo: PendingPhoto): photo is PendingPhoto & { file: File } =>
  photo.file !== null;

export type ResolvedPendingPhotos = { urls: string[]; imageAssetIds: (string | null)[] };

export type UploadPhotos = (files: File[]) => Promise<{ url: string; assetId: string }[]>;

export const resolvePendingPhotoAssets = async (
  photos: PendingPhoto[],
  defaultMimeType: string,
  uploadPhotos: UploadPhotos,
): Promise<ResolvedPendingPhotos> => {
  const newPhotos = photos.filter(isNewPhoto);
  if (newPhotos.length === 0) {
    return { urls: photos.map((photo) => photo.url), imageAssetIds: photos.map(() => null) };
  }

  const files = await Promise.all(
    newPhotos.map((photo) => {
      if (!photo.croppedAreaPixels) {
        throw new Error("That photo isn't cropped yet — reselect it and try again.");
      }
      return getCroppedImageFile(
        photo.url,
        photo.croppedAreaPixels,
        photo.file.name,
        photo.file.type || defaultMimeType,
      );
    }),
  );
  const uploadedFiles = await uploadPhotos(files);
  const remainingUploadedFiles = [...uploadedFiles];

  const urls: string[] = [];
  const imageAssetIds: (string | null)[] = [];
  for (const photo of photos) {
    if (!photo.file) {
      urls.push(photo.url);
      imageAssetIds.push(null);
      continue;
    }
    const uploaded = remainingUploadedFiles.shift();
    if (!uploaded) throw new Error("Photo upload returned fewer results than expected");
    urls.push(uploaded.url);
    imageAssetIds.push(uploaded.assetId);
  }
  return { urls, imageAssetIds };
};
