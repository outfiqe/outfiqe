"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  DEFAULT_IMAGE_MIME_TYPE,
  PendingPhotoThumbnailRail,
  PhotoCropPane,
  PRODUCT_CROP_BOX_STYLE,
  PRODUCT_PHOTO_ASPECT,
  ProductAudienceField,
  resolvePendingPhotoAssets,
  usePendingPhotos,
} from "@outfiqe/components";
import { Button, FormBanner, Input, MultiSelect, toast } from "@outfiqe/design-system";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";

import { useCategories } from "@/features/categories/hooks/useCategories";
import { useAssignableProductTypes } from "@/features/products/hooks/useProductTypes";
import { uploadsApi } from "@/shared/api/uploadsApi";
import { MediaFormShell } from "@/shared/components/MediaFormShell";
import { getErrorMessage } from "@/shared/lib/errorMessages";

import type { BrandProduct } from "../api/brandProductsSchemas";
import { useUpdateProduct } from "../hooks/useUpdateProduct";
import {
  omitUnchangedBlankDetails,
  toDisclosureFormValues,
} from "../schemas/productDisclosure.schema";
import {
  buildEditProductFormSchema,
  type EditProductFormInput,
  MAX_IMAGES,
  toUpdateProductPayload,
} from "../schemas/productForm.schema";
import { ProductDisclosureInputs } from "./ProductDisclosureInputs";
import { ProductSizesSection } from "./ProductSizesSection";
import { ThriftListingFields } from "./ThriftListingFields";

const selectClass =
  "h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors focus-visible:border-foreground";

type EditProductFormProps = {
  product: BrandProduct;
  onClose: () => void;
};

export const EditProductForm = ({ product, onClose }: EditProductFormProps) => {
  const originalType = product.type;
  const update = useUpdateProduct();
  const productTypes = useAssignableProductTypes();
  const categories = useCategories();
  const pending = usePendingPhotos(MAX_IMAGES, product.imageUrls);
  const [isProcessingPhotos, setIsProcessingPhotos] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const form = useForm<EditProductFormInput>({
    resolver: zodResolver(buildEditProductFormSchema(originalType)),
    defaultValues: {
      name: product.name,
      price: product.price,
      type: originalType,
      audience: product.audience ?? undefined,
      categories: product.categorySlugs,
      imageUrls: product.imageUrls,
      imageAssetIds: product.imageUrls.map(() => null),
      lowStock: product.lowStock,
      sizeStandardId: "",
      sizes: [],
      isStretchable: product.isStretchable,
      isThrift: product.isThrift,
      thriftConditionRating: product.thriftConditionRating ?? undefined,
      thriftConditionNotes: product.thriftConditionNotes ?? undefined,
      ...toDisclosureFormValues(product),
    },
  });

  const type = form.watch("type");
  const sizes = form.watch("sizes") ?? [];
  const typeChanged = type !== originalType;
  const supportsFitRanges =
    productTypes.data?.find((productType) => productType.slug === type)?.supportsFitRanges ?? false;
  const typeField = form.register("type");
  const typeSelectId = useId();
  const nameInputId = useId();
  const priceInputId = useId();
  const categoriesSelectId = useId();

  const submitEdit = form.handleSubmit(async (values) => {
    try {
      await update.mutateAsync({
        productId: product.id,
        input: omitUnchangedBlankDetails(
          toUpdateProductPayload(values, {
            hasTypeChanged: typeChanged,
            supportsFitRanges,
          }),
          product,
        ),
      });
      toast.success("Product updated");
      onClose();
    } catch {
      return;
    }
  });

  const handleSaveChanges = async () => {
    setIsProcessingPhotos(true);
    setPhotoError(null);
    try {
      const resolved = await resolvePendingPhotoAssets(
        pending.photos,
        DEFAULT_IMAGE_MIME_TYPE,
        uploadsApi.uploadWithPipeline,
      );
      form.setValue("imageUrls", resolved.urls, { shouldValidate: true });
      form.setValue("imageAssetIds", resolved.imageAssetIds, { shouldValidate: true });
      await submitEdit();
    } catch (photoUploadError) {
      setPhotoError(getErrorMessage(photoUploadError));
    } finally {
      setIsProcessingPhotos(false);
    }
  };

  const isSaving = isProcessingPhotos || update.isPending;

  return (
    <>
      {update.isError && <FormBanner>{getErrorMessage(update.error)}</FormBanner>}

      <MediaFormShell
        photoAspect={PRODUCT_PHOTO_ASPECT}
        photos={
          <PhotoCropPane
            pending={pending}
            maxPhotos={MAX_IMAGES}
            aspect={PRODUCT_PHOTO_ASPECT}
            cropAreaStyle={PRODUCT_CROP_BOX_STYLE}
            error={photoError}
            emptyLabel="Add a photo (optional)"
          />
        }
        footer={
          <>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => void handleSaveChanges()} isLoading={isSaving}>
              Save changes
            </Button>
          </>
        }
      >
        <PendingPhotoThumbnailRail
          photos={pending.photos}
          activePhotoId={pending.activePhoto?.id}
          onSelect={pending.setActiveId}
          onRemove={pending.removePhoto}
        />

        <div>
          <label htmlFor={nameInputId} className="mb-1.5 block text-sm font-medium text-foreground">
            Product name
          </label>
          <Input
            placeholder="Linen band-collar shirt"
            id={nameInputId}
            {...form.register("name")}
          />
          {form.formState.errors.name && (
            <p className="mt-1.5 text-xs text-destructive">{form.formState.errors.name.message}</p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor={priceInputId}
              className="mb-1.5 block text-sm font-medium text-foreground"
            >
              Price (Rs.)
            </label>
            <Input
              type="number"
              min={1}
              id={priceInputId}
              {...form.register("price", { valueAsNumber: true })}
            />
            {form.formState.errors.price && (
              <p className="mt-1.5 text-xs text-destructive">
                {form.formState.errors.price.message}
              </p>
            )}
          </div>
          <div className="flex items-end pb-2.5">
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                className="size-4 rounded border-border"
                checked={form.watch("lowStock") ?? false}
                onChange={(event) => form.setValue("lowStock", event.target.checked)}
              />
              Mark as low stock
            </label>
          </div>
        </div>

        <div>
          <label
            htmlFor={typeSelectId}
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            Type
          </label>
          <select
            id={typeSelectId}
            className={selectClass}
            {...typeField}
            onChange={(event) => {
              typeField.onChange(event);
              form.setValue("sizes", []);
              form.setValue("sizeStandardId", "");
            }}
          >
            {productTypes.data?.map((productType) => (
              <option key={productType.slug} value={productType.slug}>
                {productType.label}
              </option>
            ))}
          </select>
          {typeChanged && (
            <p className="mt-1.5 text-xs text-muted-foreground">
              Changing type retires this product&apos;s current sizes — pick new ones for the new
              type below. Sizes that already have orders can&apos;t be removed; you&apos;ll need to
              undo the type change if that happens.
            </p>
          )}
        </div>

        {typeChanged && (
          <ProductSizesSection
            sizeStandardId={form.watch("sizeStandardId")}
            onSizeStandardChange={(nextStandardId) =>
              form.setValue("sizeStandardId", nextStandardId, { shouldValidate: true })
            }
            sizes={sizes}
            onSizesChange={(nextSizes) =>
              form.setValue("sizes", nextSizes, { shouldValidate: true })
            }
            isStretchable={form.watch("isStretchable")}
            onStretchChange={(isStretchable) => form.setValue("isStretchable", isStretchable)}
            supportsFitRanges={supportsFitRanges}
            sizeStandardError={form.formState.errors.sizeStandardId?.message}
            sizesError={form.formState.errors.sizes?.message}
          />
        )}

        <ProductAudienceField
          value={form.watch("audience") ?? null}
          onChange={(audience) => form.setValue("audience", audience, { shouldValidate: true })}
          errorMessage={form.formState.errors.audience?.message}
        />

        <ProductDisclosureInputs registerField={form.register} errors={form.formState.errors} />

        <ThriftListingFields
          isThrift={form.watch("isThrift") ?? false}
          onIsThriftChange={(next) => form.setValue("isThrift", next, { shouldValidate: true })}
          conditionRating={form.watch("thriftConditionRating")}
          onConditionRatingChange={(next) =>
            form.setValue("thriftConditionRating", next, { shouldValidate: true })
          }
          conditionNotes={form.watch("thriftConditionNotes") ?? ""}
          onConditionNotesChange={(next) =>
            form.setValue("thriftConditionNotes", next, { shouldValidate: true })
          }
          conditionError={form.formState.errors.thriftConditionRating?.message}
        />

        <div>
          <label
            htmlFor={categoriesSelectId}
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            Categories
          </label>
          <MultiSelect
            id={categoriesSelectId}
            options={
              categories.data?.map((category) => ({
                value: category.slug,
                label: category.name,
              })) ?? []
            }
            value={form.watch("categories") ?? []}
            onChange={(next) => form.setValue("categories", next, { shouldValidate: true })}
            placeholder="Add a category"
          />
          {form.formState.errors.categories && (
            <p className="mt-1.5 text-xs text-destructive">
              {form.formState.errors.categories.message}
            </p>
          )}
        </div>
      </MediaFormShell>
    </>
  );
};
