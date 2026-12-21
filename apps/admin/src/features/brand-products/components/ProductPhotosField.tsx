import {
  PendingPhotoThumbnailRail,
  PhotoCropPane,
  PRODUCT_PHOTO_ASPECT,
} from "@outfiqe/components";

import { MAX_PRODUCT_IMAGES, PRODUCT_CROP_AREA_STYLE } from "../constants/brandProducts.constants";
import type { ProductPhotos } from "../hooks/useProductPhotos";

type ProductPhotosFieldProps = {
  photos: ProductPhotos;
};

export const ProductPhotosField = ({ photos }: ProductPhotosFieldProps) => {
  const { pending, uploadError } = photos;

  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Photos (optional)
      </legend>
      <div className="flex w-full max-w-xs flex-col overflow-hidden rounded-lg border border-border">
        <PhotoCropPane
          pending={pending}
          maxPhotos={MAX_PRODUCT_IMAGES}
          aspect={PRODUCT_PHOTO_ASPECT}
          cropAreaStyle={PRODUCT_CROP_AREA_STYLE}
          error={uploadError}
        />
      </div>
      <div className="mt-2">
        <PendingPhotoThumbnailRail
          photos={pending.photos}
          activePhotoId={pending.activePhoto?.id}
          onSelect={pending.setActiveId}
          onRemove={pending.removePhoto}
        />
      </div>
    </fieldset>
  );
};
