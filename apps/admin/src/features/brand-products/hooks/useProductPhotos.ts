import {
  DEFAULT_IMAGE_MIME_TYPE,
  resolvePendingPhotoAssets,
  usePendingPhotos,
} from "@outfiqe/components";
import { useEffect, useRef, useState } from "react";

import { getErrorMessage } from "@/lib/errorMessages";
import { uploadsApi } from "@/lib/uploadsApi";

import type { ProductImage } from "../api/brandProductsSchemas";
import { MAX_PRODUCT_IMAGES } from "../constants/brandProducts.constants";

export const useProductPhotos = (savedImageUrls?: string[]) => {
  const pending = usePendingPhotos(MAX_PRODUCT_IMAGES, savedImageUrls);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const isUploadingRef = useRef(false);
  const isFormOpenRef = useRef(true);

  useEffect(() => {
    isFormOpenRef.current = true;
    return () => {
      isFormOpenRef.current = false;
    };
  }, []);

  const uploadPhotos = async (): Promise<ProductImage[] | null> => {
    if (isUploadingRef.current) return null;
    isUploadingRef.current = true;
    setIsUploading(true);
    setUploadError(null);
    try {
      const { urls, imageAssetIds } = await resolvePendingPhotoAssets(
        pending.photos,
        DEFAULT_IMAGE_MIME_TYPE,
        uploadsApi.uploadWithPipeline,
      );
      if (!isFormOpenRef.current) return null;
      return urls.map((url, position) => ({ url, assetId: imageAssetIds[position] ?? null }));
    } catch (error) {
      setUploadError(getErrorMessage(error));
      return null;
    } finally {
      isUploadingRef.current = false;
      setIsUploading(false);
    }
  };

  return {
    pending,
    isUploading,
    uploadError,
    isAwaitingPhotos: pending.isImportingFile || pending.hasUnresolvedCrop,
    uploadPhotos,
  };
};

export type ProductPhotos = ReturnType<typeof useProductPhotos>;
