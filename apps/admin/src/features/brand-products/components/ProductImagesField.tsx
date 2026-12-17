import { Button } from "@outfiqe/design-system";
import { X } from "lucide-react";
import { useRef, useState } from "react";

import { getErrorMessage } from "@/lib/errorMessages";
import { uploadsApi } from "@/lib/uploadsApi";

import type { ProductImage } from "../api/brandProductsSchemas";
import { MAX_PRODUCT_IMAGES } from "../constants/brandProducts.constants";

type ProductImagesFieldProps = {
  images: ProductImage[];
  onChange: (images: ProductImage[]) => void;
};

export const ProductImagesField = ({ images, onChange }: ProductImagesFieldProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const canAddImage = images.length < MAX_PRODUCT_IMAGES;

  const uploadChosenFile = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadError(null);
    try {
      const [uploaded] = await uploadsApi.uploadWithPipeline([file]);
      if (uploaded) onChange([...images, { url: uploaded.url, assetId: uploaded.assetId }]);
    } catch (error) {
      setUploadError(getErrorMessage(error));
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const removeImage = (imageUrl: string) => onChange(images.filter(({ url }) => url !== imageUrl));

  return (
    <fieldset>
      <legend className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Photos ({images.length} of {MAX_PRODUCT_IMAGES})
      </legend>
      <ul className="flex flex-wrap gap-3">
        {images.map(({ url }, position) => (
          <li key={url} className="relative">
            <div
              role="img"
              aria-label={`Product photo ${position + 1}`}
              className="size-20 rounded-lg border border-border bg-muted bg-cover bg-center"
              style={{ backgroundImage: `url(${url})` }}
            />
            <button
              type="button"
              aria-label={`Remove photo ${position + 1}`}
              onClick={() => removeImage(url)}
              className="absolute -right-2 -top-2 flex size-6 cursor-pointer items-center justify-center rounded-full border border-border bg-background text-foreground shadow-sm hover:bg-muted"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {canAddImage && (
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            isLoading={isUploading}
            onClick={() => fileInputRef.current?.click()}
          >
            Add a photo
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Choose a product photo"
            className="hidden"
            onChange={(event) => void uploadChosenFile(event.target.files)}
          />
        </>
      )}
      {uploadError && (
        <p role="alert" className="mt-2 text-xs font-medium text-destructive">
          {uploadError}
        </p>
      )}
    </fieldset>
  );
};
