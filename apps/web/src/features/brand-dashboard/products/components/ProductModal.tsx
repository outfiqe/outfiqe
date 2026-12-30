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
import { Button, FormBanner, Input, Modal, MultiSelect, toast } from "@outfiqe/design-system";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { useForm } from "react-hook-form";

import {
  BRAND_COMPLIANCE_QUERY_ROOT,
  COMPLIANCE_PATH,
} from "@/features/brand-compliance/constants/brandCompliance.constants";
import { useCategories } from "@/features/categories/hooks/useCategories";
import { useAssignableProductTypes } from "@/features/products/hooks/useProductTypes";
import { uploadsApi } from "@/shared/api/uploadsApi";
import { MediaFormShell } from "@/shared/components/MediaFormShell";
import { getErrorMessage } from "@/shared/lib/errorMessages";

import { useCreateProduct } from "../hooks/useCreateProduct";
import {
  isMissingProductDetails,
  omitBlankDetails,
  REQUIRED_DISCLOSURE_FIELDS,
} from "../schemas/productDisclosure.schema";
import {
  MAX_IMAGES,
  type ProductFormInput,
  productFormSchema,
  toCreateProductPayload,
} from "../schemas/productForm.schema";
import { isMissingBusinessDetailsError } from "../utils/businessDetails";
import { revealFirstFormError } from "../utils/revealFirstFormError";
import { ProductDisclosureInputs } from "./ProductDisclosureInputs";
import { ProductSizesSection } from "./ProductSizesSection";
import { ThriftListingFields } from "./ThriftListingFields";

const selectClass =
  "h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors focus-visible:border-foreground";

type ProductModalProps = {
  open: boolean;
  onClose: () => void;
};

export const ProductModal = ({ open, onClose }: ProductModalProps) => {
  const create = useCreateProduct();
  const queryClient = useQueryClient();
  const productTypes = useAssignableProductTypes();
  const categories = useCategories();
  const pending = usePendingPhotos(MAX_IMAGES);
  const [isProcessingPhotos, setIsProcessingPhotos] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const formFieldsRef = useRef<HTMLDivElement>(null);

  const form = useForm<ProductFormInput>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      name: "",
      price: 0,
      type: "",
      categories: [],
      imageUrls: [],
      imageAssetIds: [],
      lowStock: false,
      sizeStandardId: "",
      sizes: [],
      isStretchable: null,
      isThrift: false,
    },
  });

  const type = form.watch("type");
  const sizes = form.watch("sizes") ?? [];
  const supportsFitRanges =
    productTypes.data?.find((productType) => productType.slug === type)?.supportsFitRanges ?? false;
  const typeField = form.register("type");
  const typeSelectId = useId();
  const nameInputId = useId();
  const priceInputId = useId();
  const categoriesSelectId = useId();

  const close = () => {
    create.reset();
    form.reset();
    setPhotoError(null);
    pending.reset();
    onClose();
  };

  const submitProduct = form.handleSubmit(async (values) => {
    try {
      await create.mutateAsync(omitBlankDetails(toCreateProductPayload(values, supportsFitRanges)));
      toast.success("Product added");
      close();
    } catch (createError) {
      if (isMissingBusinessDetailsError(createError)) {
        void queryClient.invalidateQueries({ queryKey: [BRAND_COMPLIANCE_QUERY_ROOT] });
      }
      if (!isMissingProductDetails(createError)) return;
      REQUIRED_DISCLOSURE_FIELDS.filter((field) => !values[field]).forEach((field) =>
        form.setError(field, { message: createError.message }),
      );
      requestAnimationFrame(() => revealFirstFormError(formFieldsRef.current));
    }
  });

  const handleSubmitProduct = async () => {
    const isFormValid = await form.trigger();
    if (!isFormValid) {
      requestAnimationFrame(() => revealFirstFormError(formFieldsRef.current));
      return;
    }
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
      await submitProduct();
    } catch (photoUploadError) {
      setPhotoError(getErrorMessage(photoUploadError));
    } finally {
      setIsProcessingPhotos(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Add a product"
      description="New products go live after a quick review."
      className="h-dvh max-h-dvh rounded-none sm:h-auto sm:max-h-[90vh] sm:max-w-4xl sm:rounded-2xl"
    >
      {create.isError && (
        <FormBanner>
          {getErrorMessage(create.error)}
          {isMissingBusinessDetailsError(create.error) && (
            <Link href={COMPLIANCE_PATH} className="ml-1 font-semibold underline">
              Open business details
            </Link>
          )}
        </FormBanner>
      )}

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
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button
              onClick={() => void handleSubmitProduct()}
              disabled={isProcessingPhotos || create.isPending}
            >
              {isProcessingPhotos
                ? "Processing…"
                : create.isPending
                  ? "Submitting…"
                  : "Submit for review"}
            </Button>
          </>
        }
      >
        <div ref={formFieldsRef} className="space-y-5">
          <PendingPhotoThumbnailRail
            photos={pending.photos}
            activePhotoId={pending.activePhoto?.id}
            onSelect={pending.setActiveId}
            onRemove={pending.removePhoto}
          />

          <div>
            <label
              htmlFor={nameInputId}
              className="mb-1.5 block text-sm font-medium text-foreground"
            >
              Product name
            </label>
            <Input
              placeholder="Linen band-collar shirt"
              id={nameInputId}
              {...form.register("name")}
            />
            {form.formState.errors.name && (
              <p role="alert" className="mt-1.5 text-xs text-destructive">
                {form.formState.errors.name.message}
              </p>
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
                <p role="alert" className="mt-1.5 text-xs text-destructive">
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
              }}
            >
              <option value="" disabled>
                Select a type
              </option>
              {productTypes.data?.map((productType) => (
                <option key={productType.slug} value={productType.slug}>
                  {productType.label}
                </option>
              ))}
            </select>
          </div>

          <ProductAudienceField
            value={form.watch("audience") ?? null}
            onChange={(audience) => form.setValue("audience", audience, { shouldValidate: true })}
            errorMessage={form.formState.errors.audience?.message}
          />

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
              <p role="alert" className="mt-1.5 text-xs text-destructive">
                {form.formState.errors.categories.message}
              </p>
            )}
          </div>
        </div>
      </MediaFormShell>
    </Modal>
  );
};
