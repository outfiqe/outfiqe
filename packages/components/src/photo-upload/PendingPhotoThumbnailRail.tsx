"use client";

import { cn } from "@outfiqe/design-system";
import { X } from "lucide-react";

import type { PendingPhoto } from "./usePendingPhotos";

type PendingPhotoThumbnailRailProps = {
  photos: PendingPhoto[];
  activePhotoId: string | null | undefined;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
};

export const PendingPhotoThumbnailRail = ({
  photos,
  activePhotoId,
  onSelect,
  onRemove,
}: PendingPhotoThumbnailRailProps) => {
  if (photos.length <= 1) return null;

  return (
    <div className="flex gap-2 overflow-x-auto overflow-y-hidden p-1">
      {photos.map((photo) => (
        <div key={photo.id} className="relative size-14 shrink-0">
          <button
            type="button"
            onClick={() => onSelect(photo.id)}
            aria-label="Select photo"
            aria-pressed={photo.id === activePhotoId}
            className={cn(
              "size-full overflow-hidden rounded-lg bg-cover bg-center ring-2 ring-offset-2 ring-offset-background transition-shadow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              photo.id === activePhotoId ? "ring-foreground" : "ring-transparent hover:ring-border",
            )}
            style={{ backgroundImage: `url(${photo.url})` }}
          />
          <button
            type="button"
            onClick={() => onRemove(photo.id)}
            aria-label="Remove photo"
            className="absolute right-0.5 top-0.5 flex size-6 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
