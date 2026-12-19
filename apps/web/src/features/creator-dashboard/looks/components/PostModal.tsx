"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Button, FormBanner, Modal, toast } from "@outfiqe/design-system";
import { useDebouncedValue } from "@outfiqe/hooks";
import { POST_LAYOUT_ASPECT, type PostLayout } from "@outfiqe/utils";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";

import { useAuth } from "@/features/auth/context/AuthContext";
import { CommunityGuidelinesGate, useCommunityGuidelinesStatus } from "@/features/policies";
import type { PublicProduct } from "@/features/products/api/productSchemas";
import { MediaFormShell } from "@/shared/components/MediaFormShell";
import { PendingPhotoThumbnailRail } from "@/shared/components/PendingPhotoThumbnailRail";
import { PhotoCropPane } from "@/shared/components/PhotoCropPane";
import { resolvePendingPhotoAssets, usePendingPhotos } from "@/shared/hooks/usePendingPhotos";
import { getAvatarColor, initialsFor } from "@/shared/lib/avatarColor";
import { getErrorMessage } from "@/shared/lib/errorMessages";

import {
  cropBoxStyleForAspect,
  DEFAULT_IMAGE_MIME_TYPE,
  DEFAULT_POST_LAYOUT,
  MAX_PHOTOS,
  SEARCH_DEBOUNCE_MS,
} from "../constants/postModal.constants";
import { useCanTagProducts } from "../hooks/useCanTagProducts";
import { useCreateLook } from "../hooks/useCreateLook";
import { useMaxTaggedProducts } from "../hooks/useMaxTaggedProducts";
import { useTaggableProducts } from "../hooks/useTaggableProducts";
import { type LookFormInput, lookFormSchema } from "../schemas/lookForm.schema";
import { describePublishError } from "../utils/describePublishError";
import {
  collectTaggedProductSizeErrors,
  summarizeTaggedProductErrors,
} from "../utils/taggedProductSizeErrors";
import { CategoryPicker } from "./CategoryPicker";
import { LayoutPicker } from "./LayoutPicker";
import { MemberTaggingNote } from "./MemberTaggingNote";
import { ProductTagPicker } from "./ProductTagPicker";

const FIELDS_CHECKED_BEFORE_UPLOAD: (keyof LookFormInput)[] = [
  "caption",
  "layout",
  "category",
  "taggedProducts",
];

type PostModalProps = {
  open: boolean;
  onClose: () => void;
  initialPhotoFile?: File | null;
};

export const PostModal = ({ open, onClose, initialPhotoFile }: PostModalProps) => {
  const maxTaggedProducts = useMaxTaggedProducts();
  const { state } = useAuth();
  const [productFilter, setProductFilter] = useState("");
  const [productCache, setProductCache] = useState<Record<string, PublicProduct>>({});
  const debouncedFilter = useDebouncedValue(productFilter, SEARCH_DEBOUNCE_MS);
  const isSearching = debouncedFilter.trim().length > 0;
  const taggableProducts = useTaggableProducts(debouncedFilter, open && isSearching);
  const create = useCreateLook();
  const canTagProducts = useCanTagProducts();
  const { data: guidelinesStatus } = useCommunityGuidelinesStatus();
  const pendingGuidelines = guidelinesStatus?.pendingDocuments ?? [];
  const [isGuidelinesGateOpen, setIsGuidelinesGateOpen] = useState(false);

  const form = useForm<LookFormInput>({
    resolver: zodResolver(lookFormSchema),
    defaultValues: {
      imageUrls: [],
      imageAssetIds: [],
      caption: "",
      layout: DEFAULT_POST_LAYOUT,
      taggedProducts: [],
    },
  });

  const layout = (form.watch("layout") ?? DEFAULT_POST_LAYOUT) as PostLayout;
  const photoAspect = POST_LAYOUT_ASPECT[layout];
  const cropBoxStyle = cropBoxStyleForAspect(photoAspect);

  const taggedProducts = form.watch("taggedProducts");
  const taggedProductErrors = form.formState.errors.taggedProducts;
  const sizeErrors = collectTaggedProductSizeErrors(taggedProductErrors, taggedProducts);

  const pending = usePendingPhotos(MAX_PHOTOS);
  const { importFile } = pending;
  const [isProcessingPhotos, setIsProcessingPhotos] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const hasImportedInitialPhotoRef = useRef(false);

  useEffect(() => {
    if (!open) {
      hasImportedInitialPhotoRef.current = false;
      return;
    }
    if (!initialPhotoFile || hasImportedInitialPhotoRef.current) return;

    hasImportedInitialPhotoRef.current = true;
    void importFile(initialPhotoFile);
  }, [open, initialPhotoFile, importFile]);

  const close = () => {
    form.reset();
    setProductFilter("");
    setProductCache({});
    setPhotoError(null);
    pending.reset();
    onClose();
  };

  const submitLook = form.handleSubmit(async (values) => {
    try {
      await create.mutateAsync(values);
      toast.success("Look dropped");
      close();
    } catch (createError) {
      toast.error(describePublishError(createError));
    }
  });

  const publishLook = async () => {
    if (pending.photos.length === 0) return;
    const areDetailsValid = await form.trigger(FIELDS_CHECKED_BEFORE_UPLOAD);
    if (!areDetailsValid) return;
    setIsProcessingPhotos(true);
    setPhotoError(null);

    let resolved: Awaited<ReturnType<typeof resolvePendingPhotoAssets>>;
    try {
      resolved = await resolvePendingPhotoAssets(pending.photos, DEFAULT_IMAGE_MIME_TYPE);
    } catch (photoUploadError) {
      setPhotoError(getErrorMessage(photoUploadError));
      setIsProcessingPhotos(false);
      return;
    }

    setIsProcessingPhotos(false);
    form.setValue("imageUrls", resolved.urls, { shouldValidate: true });
    form.setValue("imageAssetIds", resolved.imageAssetIds, { shouldValidate: true });
    await submitLook();
  };

  const toggleProduct = (product: PublicProduct) => {
    const isTagged = taggedProducts.some((tag) => tag.productId === product.id);

    if (isTagged) {
      form.setValue(
        "taggedProducts",
        taggedProducts.filter((tag) => tag.productId !== product.id),
        { shouldValidate: true },
      );
      return;
    }

    if (taggedProducts.length >= maxTaggedProducts) return;

    setProductCache((cache) => ({ ...cache, [product.id]: product }));
    form.setValue("taggedProducts", [...taggedProducts, { productId: product.id, sizeWorn: "" }], {
      shouldValidate: true,
    });
  };

  const removeTag = (productId: string) => {
    form.setValue(
      "taggedProducts",
      taggedProducts.filter((tag) => tag.productId !== productId),
      { shouldValidate: true },
    );
  };

  const setSizeWorn = (productId: string, sizeWorn: string) => {
    form.setValue(
      "taggedProducts",
      taggedProducts.map((tag) => (tag.productId === productId ? { ...tag, sizeWorn } : tag)),
      { shouldValidate: true },
    );
  };

  const selectLayout = (nextLayout: PostLayout) => {
    form.setValue("layout", nextLayout, { shouldValidate: true });
  };

  const startPublishing = () => {
    if (pendingGuidelines.length > 0) {
      setIsGuidelinesGateOpen(true);
      return;
    }
    void publishLook();
  };

  const publishAfterGuidelinesAccepted = () => {
    setIsGuidelinesGateOpen(false);
    void publishLook();
  };

  const searchResults = taggableProducts.data?.products ?? [];

  return (
    <Modal
      open={open}
      onClose={close}
      title="New drop"
      description="Share a fit and tag the pieces you're wearing."
      className="h-dvh max-h-dvh rounded-none sm:h-auto sm:max-h-[90vh] sm:max-w-4xl sm:rounded-2xl"
    >
      {create.isError && <FormBanner>{describePublishError(create.error)}</FormBanner>}

      <MediaFormShell
        photoAspect={photoAspect}
        photos={
          <PhotoCropPane
            pending={pending}
            maxPhotos={MAX_PHOTOS}
            aspect={photoAspect}
            cropAreaStyle={cropBoxStyle}
            error={photoError ?? form.formState.errors.imageUrls?.message}
          />
        }
        footer={
          <>
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button
              onClick={startPublishing}
              disabled={pending.photos.length === 0 || pending.hasUnresolvedCrop}
              isLoading={isProcessingPhotos || create.isPending}
            >
              Drop look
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

        <div className="flex items-center gap-2.5">
          <span
            aria-hidden
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
            style={{ backgroundColor: getAvatarColor(state.user?.id ?? "") }}
          >
            {initialsFor(state.user?.name ?? "")}
          </span>
          <span className="text-sm font-semibold text-foreground">{state.user?.name}</span>
        </div>

        <label htmlFor="post-modal-caption" className="sr-only">
          Caption
        </label>
        <textarea
          id="post-modal-caption"
          rows={4}
          placeholder="Write your caption here…."
          className="w-full resize-none bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
          {...form.register("caption")}
        />

        <LayoutPicker
          selected={layout}
          onSelect={selectLayout}
          disabled={pending.photos.length > 0}
        />

        <CategoryPicker
          selected={form.watch("category")}
          onSelect={(category) => form.setValue("category", category, { shouldValidate: true })}
          error={form.formState.errors.category?.message}
        />

        {canTagProducts ? (
          <ProductTagPicker
            taggedProducts={taggedProducts}
            maxTaggedProducts={maxTaggedProducts}
            productCache={productCache}
            onToggleProduct={toggleProduct}
            onRemoveTag={removeTag}
            onSizeChange={setSizeWorn}
            sizeErrors={sizeErrors}
            productFilter={productFilter}
            onFilterChange={setProductFilter}
            debouncedFilter={debouncedFilter}
            isSearching={isSearching}
            isSearchLoading={taggableProducts.isLoading}
            searchResults={searchResults}
            error={summarizeTaggedProductErrors(taggedProductErrors, sizeErrors)}
          />
        ) : (
          <MemberTaggingNote />
        )}
      </MediaFormShell>

      {isGuidelinesGateOpen && (
        <CommunityGuidelinesGate
          documents={pendingGuidelines}
          onAccepted={publishAfterGuidelinesAccepted}
          onCancel={() => setIsGuidelinesGateOpen(false)}
        />
      )}
    </Modal>
  );
};
