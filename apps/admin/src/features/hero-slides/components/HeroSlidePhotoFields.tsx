import { Button } from "@outfiqe/design-system";
import { HERO_FOCUS } from "@outfiqe/utils";
import { useFormContext, useWatch } from "react-hook-form";

import { ImageUpload } from "@/components/ImageUpload";

import type { HeroSlideFormValues } from "../schemas/heroSlideForm.schema";
import { HeroFocusPicker } from "./HeroFocusPicker";
import { HeroSlidePreview } from "./HeroSlidePreview";

export const HeroSlidePhotoFields = () => {
  const { control, setValue, getValues } = useFormContext<HeroSlideFormValues>();
  const watchedValues = useWatch({ control });
  const slide = { ...getValues(), ...watchedValues, products: getValues("products") };
  const { imageUrl, phoneImageUrl, focusX, focusY } = slide;

  const replaceMainPhoto = (upload: { url: string; imageAssetId: string }) => {
    setValue("imageUrl", upload.url);
    setValue("imageAssetId", upload.imageAssetId);
    setValue("focusX", HERO_FOCUS.CENTER);
    setValue("focusY", HERO_FOCUS.CENTER);
  };

  const setPhonePhoto = (upload: { url: string; imageAssetId: string } | null) => {
    setValue("phoneImageUrl", upload?.url ?? null);
    setValue("phoneImageAssetId", upload?.imageAssetId ?? null);
  };

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <h3 className="text-sm font-medium text-foreground">Photo</h3>
        <p className="text-xs text-muted-foreground">
          One photo is used on every screen. Best size: 2560 × 1280, with no text on it.
        </p>
        <ImageUpload value={imageUrl} onUploaded={replaceMainPhoto} />
      </div>

      {imageUrl && (
        <HeroFocusPicker
          imageUrl={imageUrl}
          focusX={focusX}
          focusY={focusY}
          onChange={(focusPoint) => {
            setValue("focusX", focusPoint.focusX);
            setValue("focusY", focusPoint.focusY);
          }}
        />
      )}

      <div className="space-y-3">
        <h3 className="text-sm font-medium text-foreground">Preview</h3>
        <HeroSlidePreview slide={slide} screen="COMPUTER" />
        <HeroSlidePreview slide={slide} screen="PHONE" />
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium text-foreground">Different photo for phones</h3>
        <p className="text-xs text-muted-foreground">
          Optional. Only needed when the phone preview cuts off something important. Best size: 1080
          × 1350.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <ImageUpload value={phoneImageUrl} onUploaded={setPhonePhoto} />
          {phoneImageUrl && (
            <Button type="button" variant="ghost" onClick={() => setPhonePhoto(null)}>
              Use the main photo
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
