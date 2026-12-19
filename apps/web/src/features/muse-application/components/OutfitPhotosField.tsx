"use client";

import { Button, HiddenFileInput } from "@outfiqe/design-system";
import { MUSE_APPLICATION_MAX_PHOTOS, MUSE_APPLICATION_MIN_PHOTOS } from "@outfiqe/utils";
import { ImagePlus, Loader2, X } from "lucide-react";
import { useRef } from "react";

import {
  MAX_PHOTO_SIZE_MB,
  PHOTO_FILE_INPUT_ACCEPT,
  PHOTO_UPLOAD_STATUS,
} from "../constants/museApplication.constants";
import type { useMusePhotoUploads } from "../hooks/useMusePhotoUploads";

type MusePhotoUploads = ReturnType<typeof useMusePhotoUploads>;

type OutfitPhotosFieldProps = {
  photoUploads: MusePhotoUploads;
  existingPhotoUrls: string[];
  isKeepingExistingPhotos: boolean;
  onKeepExistingPhotosChange: (isKeeping: boolean) => void;
  errorMessage: string | null;
};

const PHOTO_TILE_CLASSES =
  "relative aspect-square overflow-hidden rounded-lg border border-border bg-muted";

const PhotoImage = ({ url, label }: { url: string; label: string }) => (
  <div
    role="img"
    aria-label={label}
    className="absolute inset-0 bg-cover bg-center"
    style={{ backgroundImage: `url(${url})` }}
  />
);

export const OutfitPhotosField = ({
  photoUploads,
  existingPhotoUrls,
  isKeepingExistingPhotos,
  onKeepExistingPhotosChange,
  errorMessage,
}: OutfitPhotosFieldProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { photos, rejectionMessages, addFiles, retryPhoto, removePhoto, resetPhotos } =
    photoUploads;
  const hasExistingPhotos = existingPhotoUrls.length > 0;
  const canAddMorePhotos = photos.length < MUSE_APPLICATION_MAX_PHOTOS;

  const addSelectedFiles = (selectedFiles: FileList | null) => {
    if (selectedFiles) addFiles(Array.from(selectedFiles));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const replaceExistingPhotos = () => {
    resetPhotos();
    onKeepExistingPhotosChange(false);
  };

  const keepExistingPhotos = () => {
    resetPhotos();
    onKeepExistingPhotosChange(true);
  };

  return (
    <section aria-labelledby="muse-photos-heading" className="space-y-4">
      <div>
        <h2 id="muse-photos-heading" className="font-display text-lg font-bold text-foreground">
          Your outfit photos
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Not on social media? Show us your style with {MUSE_APPLICATION_MIN_PHOTOS} to{" "}
          {MUSE_APPLICATION_MAX_PHOTOS} photos of you wearing outfits you put together.
        </p>
      </div>

      {isKeepingExistingPhotos ? (
        <div className="space-y-3">
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {existingPhotoUrls.map((photoUrl, photoIndex) => (
              <li key={photoUrl} className={PHOTO_TILE_CLASSES}>
                <PhotoImage url={photoUrl} label={`Your submitted photo ${photoIndex + 1}`} />
              </li>
            ))}
          </ul>
          <Button type="button" variant="outline" size="sm" onClick={replaceExistingPhotos}>
            Replace photos
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {photos.map((photo, photoIndex) => {
              const photoLabel = `Outfit photo ${photoIndex + 1}`;
              return (
                <li key={photo.clientId} className={PHOTO_TILE_CLASSES}>
                  <PhotoImage url={photo.previewUrl} label={photoLabel} />
                  {photo.status === PHOTO_UPLOAD_STATUS.UPLOADING && (
                    <div
                      role="status"
                      className="absolute inset-0 flex items-center justify-center gap-1 bg-background/70 text-xs text-foreground"
                    >
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      Uploading
                    </div>
                  )}
                  {photo.status === PHOTO_UPLOAD_STATUS.FAILED && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-background/85 p-1 text-center text-xs text-destructive">
                      <span>Upload failed</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-3 text-xs"
                        onClick={() => retryPhoto(photo.clientId)}
                      >
                        Retry
                      </Button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => removePhoto(photo.clientId)}
                    aria-label={`Remove ${photoLabel}`}
                    className="absolute right-1 top-1 flex size-6 cursor-pointer items-center justify-center rounded-full bg-background/90 text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
            {canAddMorePhotos && (
              <li>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex aspect-square w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border text-xs text-muted-foreground transition-colors hover:border-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <ImagePlus className="size-5" aria-hidden="true" />
                  Add photos
                </button>
              </li>
            )}
          </ul>
          <HiddenFileInput
            inputRef={fileInputRef}
            onFilesSelected={addSelectedFiles}
            multiple
            accept={PHOTO_FILE_INPUT_ACCEPT}
          />
          {hasExistingPhotos && (
            <Button type="button" variant="ghost" size="sm" onClick={keepExistingPhotos}>
              Keep my current photos
            </Button>
          )}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        JPG, PNG or WebP, up to {MAX_PHOTO_SIZE_MB} MB each.
        {!isKeepingExistingPhotos && ` ${photos.length} of ${MUSE_APPLICATION_MAX_PHOTOS} added.`}
      </p>

      {rejectionMessages.length > 0 && (
        <ul role="alert" className="space-y-1 text-xs font-medium text-destructive">
          {rejectionMessages.map((rejectionMessage) => (
            <li key={rejectionMessage}>{rejectionMessage}</li>
          ))}
        </ul>
      )}
      {errorMessage && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {errorMessage}
        </p>
      )}
    </section>
  );
};
