import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Form, FormBanner, Modal, Skeleton } from "@outfiqe/design-system";
import { useId } from "react";
import { useForm, useWatch } from "react-hook-form";

import { SizeStandardFormModal } from "@/features/brand-size-standards/components/SizeStandardFormModal";
import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";
import { getErrorMessage } from "@/lib/errorMessages";
import { FORM_VALIDATION_MODE } from "@/lib/formValidation";

import type { BrandProduct } from "../api/brandProductsSchemas";
import { PRODUCT_TYPE_LOCKED_MESSAGE } from "../constants/brandProducts.constants";
import { useInlineSizeStandard } from "../hooks/useInlineSizeStandard";
import { useAssignableProductTypes, useProductCategories } from "../hooks/useProductFormOptions";
import { useUpdateProduct } from "../hooks/useProductMutations";
import { useProductPhotos } from "../hooks/useProductPhotos";
import { buildProductFormSchema, type ProductFormValues } from "../schemas/productForm.schema";
import { buildProductUpdate, toProductEditFormValues } from "../utils/productEdit.utils";
import { toFitTypeSlugs } from "../utils/productSizes.utils";
import { ProductAudienceFormField } from "./ProductAudienceFormField";
import { ProductBasicsFields } from "./ProductBasicsFields";
import { ProductCategoriesField } from "./ProductCategoriesField";
import { ProductDisclosureFields } from "./ProductDisclosureFields";
import { ProductPhotosField } from "./ProductPhotosField";
import { ProductSizesSection } from "./ProductSizesSection";
import { ProductTypeField } from "./ProductTypeField";
import { ThriftListingFields } from "./ThriftListingFields";

const TYPE_CHANGE_WARNING =
  "Changing type retires this product's current sizes, so pick new ones below. Sizes that already " +
  "have orders can't be removed. If that happens, change the type back.";

const keepOpenWhileNestedModalShows = () => undefined;

type EditProductModalProps = {
  product: BrandProduct;
  canChangePrice: boolean;
  canChangeType: boolean;
  onClose: () => void;
};

export const EditProductModal = ({
  product,
  canChangePrice,
  canChangeType,
  onClose,
}: EditProductModalProps) => {
  const updateProduct = useUpdateProduct(product.id);
  const productTypes = useAssignableProductTypes();
  const categories = useProductCategories();
  const photos = useProductPhotos(product.imageUrls);
  const formId = useId();
  const fitTypeSlugs = toFitTypeSlugs(productTypes.data);
  const form = useForm<ProductFormValues>({
    resolver: zodResolver(buildProductFormSchema({ savedType: product.type, fitTypeSlugs })),
    mode: FORM_VALIDATION_MODE,
    defaultValues: toProductEditFormValues(product),
  });
  const type = useWatch({ control: form.control, name: "type" });
  const hasTypeChanged = type !== product.type;
  const supportsFitRanges = fitTypeSlugs.has(type);
  const optionsError = productTypes.error ?? categories.error;
  const areOptionsLoading = productTypes.isLoading || categories.isLoading;
  const {
    isCreatingSizeStandard,
    openSizeStandardForm,
    closeSizeStandardForm,
    selectCreatedSizeStandard,
  } = useInlineSizeStandard(form);
  const isSaving = photos.isUploading || updateProduct.isPending;

  const resetSizesForType = (nextType: string) => {
    form.setValue("sizeStandardId", "");
    form.setValue("sizes", []);
    if (!fitTypeSlugs.has(nextType)) form.setValue("isStretchable", null);
    else if (nextType === product.type) form.setValue("isStretchable", product.isStretchable);
  };

  const describeTypeChoice = () => {
    if (!canChangeType) return PRODUCT_TYPE_LOCKED_MESSAGE;
    return hasTypeChanged ? TYPE_CHANGE_WARNING : undefined;
  };

  const submitProductEdit = form.handleSubmit(async (values) => {
    const images = await photos.uploadPhotos();
    if (!images) return;
    const update = buildProductUpdate({
      product,
      values,
      images,
      canChangePrice,
      canChangeType,
      supportsFitRanges,
    });
    if (Object.keys(update).length === 0) {
      onClose();
      return;
    }
    updateProduct.mutate(update, { onSuccess: onClose });
  });

  return (
    <>
      <Modal
        open
        onClose={isCreatingSizeStandard ? keepOpenWhileNestedModalShows : onClose}
        title="Edit product"
        description={product.name}
        className="sm:max-w-2xl"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              form={formId}
              isLoading={isSaving}
              disabled={photos.isAwaitingPhotos}
            >
              Save changes
            </Button>
          </div>
        }
      >
        <Form {...form}>
          <form id={formId} onSubmit={submitProductEdit} noValidate className="space-y-4">
            {updateProduct.isError && (
              <FormBanner>{getBrandActionErrorMessage(updateProduct.error)}</FormBanner>
            )}
            <ProductBasicsFields canChangePrice={canChangePrice} />
            {areOptionsLoading && (
              <div role="status" aria-label="Loading product options" className="space-y-3">
                <Skeleton className="h-11 w-full" />
                <Skeleton className="h-11 w-full" />
              </div>
            )}
            {optionsError && <FormBanner>{getErrorMessage(optionsError)}</FormBanner>}
            {!areOptionsLoading && !optionsError && (
              <>
                <ProductTypeField
                  productTypes={productTypes.data ?? []}
                  savedType={product.type}
                  isDisabled={!canChangeType}
                  note={describeTypeChoice()}
                  onTypeChange={resetSizesForType}
                />
                {hasTypeChanged && (
                  <ProductSizesSection
                    supportsFitRanges={supportsFitRanges}
                    onCreateSizeStandard={openSizeStandardForm}
                  />
                )}
                <ProductAudienceFormField />
                <ProductCategoriesField categories={categories.data ?? []} />
              </>
            )}
            <ProductDisclosureFields />
            <ThriftListingFields />
            <ProductPhotosField photos={photos} />
          </form>
        </Form>
      </Modal>
      {isCreatingSizeStandard && (
        <SizeStandardFormModal
          onSaved={selectCreatedSizeStandard}
          onClose={closeSizeStandardForm}
        />
      )}
    </>
  );
};
