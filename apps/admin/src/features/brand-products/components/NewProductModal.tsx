import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Form, FormBanner, Modal, Skeleton } from "@outfiqe/design-system";
import { useQueryClient } from "@tanstack/react-query";
import { useId } from "react";
import { useForm, useWatch } from "react-hook-form";

import { SizeStandardFormModal } from "@/features/brand-size-standards/components/SizeStandardFormModal";
import { useSizeStandards } from "@/features/brand-size-standards/hooks/useSizeStandards";
import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";
import { ApiClientError } from "@/lib/apiClient";
import { getErrorMessage } from "@/lib/errorMessages";
import { FORM_VALIDATION_MODE } from "@/lib/formValidation";

import {
  MISSING_BUSINESS_DETAILS_CODE,
  MISSING_PRODUCT_DETAILS_CODE,
  REQUIRED_DISCLOSURE_FIELDS,
} from "../constants/brandProducts.constants";
import { useInlineSizeStandard } from "../hooks/useInlineSizeStandard";
import { useAssignableProductTypes, useProductCategories } from "../hooks/useProductFormOptions";
import { useCreateProduct } from "../hooks/useProductMutations";
import { useProductPhotos } from "../hooks/useProductPhotos";
import { BUSINESS_DETAILS_QUERY_KEY } from "../hooks/useProductUploadReadiness";
import { buildProductFormSchema, type ProductFormValues } from "../schemas/productForm.schema";
import { buildProductCreate, toNewProductFormValues } from "../utils/newProduct.utils";
import { clearFitRanges, toFitTypeSlugs } from "../utils/productSizes.utils";
import { ProductAudienceFormField } from "./ProductAudienceFormField";
import { ProductBasicsFields } from "./ProductBasicsFields";
import { ProductCategoriesField } from "./ProductCategoriesField";
import { ProductDisclosureFields } from "./ProductDisclosureFields";
import { ProductPhotosField } from "./ProductPhotosField";
import { ProductSizesSection } from "./ProductSizesSection";
import { ProductTypeField } from "./ProductTypeField";
import { ThriftListingFields } from "./ThriftListingFields";

const keepOpenWhileNestedModalShows = () => undefined;

type NewProductModalProps = {
  onClose: () => void;
};

export const NewProductModal = ({ onClose }: NewProductModalProps) => {
  const formId = useId();
  const queryClient = useQueryClient();
  const photos = useProductPhotos();
  const createProduct = useCreateProduct();
  const productTypes = useAssignableProductTypes();
  const categories = useProductCategories();
  const sizeStandards = useSizeStandards();
  const fitTypeSlugs = toFitTypeSlugs(productTypes.data);
  const form = useForm<ProductFormValues>({
    resolver: zodResolver(buildProductFormSchema({ savedType: null, fitTypeSlugs })),
    mode: FORM_VALIDATION_MODE,
    defaultValues: toNewProductFormValues(),
  });
  const type = useWatch({ control: form.control, name: "type" });
  const supportsFitRanges = fitTypeSlugs.has(type);
  const {
    isCreatingSizeStandard,
    openSizeStandardForm,
    closeSizeStandardForm,
    selectCreatedSizeStandard,
  } = useInlineSizeStandard(form);
  const isSaving = photos.isUploading || createProduct.isPending;

  const optionsError = productTypes.error ?? categories.error ?? sizeStandards.error;
  const areOptionsLoading =
    productTypes.isLoading || categories.isLoading || sizeStandards.isLoading;
  const hasNoSizeStandards = sizeStandards.data?.length === 0;

  const dropFitDataThatNoLongerApplies = (nextType: string) => {
    if (fitTypeSlugs.has(nextType)) return;
    form.setValue("isStretchable", null);
    form.setValue("sizes", clearFitRanges(form.getValues("sizes")));
  };

  const reactToRefusal = (error: unknown, values: ProductFormValues) => {
    if (!(error instanceof ApiClientError)) return;
    if (error.code === MISSING_BUSINESS_DETAILS_CODE) {
      void queryClient.invalidateQueries({ queryKey: BUSINESS_DETAILS_QUERY_KEY });
    }
    if (error.code !== MISSING_PRODUCT_DETAILS_CODE) return;
    REQUIRED_DISCLOSURE_FIELDS.filter((name) => !values[name]).forEach((name, position) =>
      form.setError(name, { message: error.message }, { shouldFocus: position === 0 }),
    );
  };

  const submitNewProduct = form.handleSubmit(async (values) => {
    const images = await photos.uploadPhotos();
    if (!images) return;
    createProduct.mutate(buildProductCreate({ values, images, supportsFitRanges }), {
      onSuccess: onClose,
      onError: (error) => reactToRefusal(error, values),
    });
  });

  return (
    <>
      <Modal
        open
        onClose={isCreatingSizeStandard ? keepOpenWhileNestedModalShows : onClose}
        title="New product"
        description="It goes live once Outfiqe has reviewed it."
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
              disabled={
                areOptionsLoading ||
                Boolean(optionsError) ||
                hasNoSizeStandards ||
                photos.isAwaitingPhotos
              }
            >
              Add product
            </Button>
          </div>
        }
      >
        {areOptionsLoading && (
          <div role="status" aria-label="Loading product options" className="space-y-3">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        )}
        {optionsError && <FormBanner>{getErrorMessage(optionsError)}</FormBanner>}
        {!areOptionsLoading && !optionsError && (
          <Form {...form}>
            <form id={formId} onSubmit={submitNewProduct} noValidate className="space-y-4">
              {createProduct.isError && (
                <FormBanner>{getBrandActionErrorMessage(createProduct.error)}</FormBanner>
              )}
              <ProductBasicsFields />
              <ProductTypeField
                productTypes={productTypes.data ?? []}
                onTypeChange={dropFitDataThatNoLongerApplies}
              />
              <ProductAudienceFormField />
              <ProductCategoriesField categories={categories.data ?? []} />
              <ProductSizesSection
                supportsFitRanges={supportsFitRanges}
                onCreateSizeStandard={openSizeStandardForm}
              />
              <ProductDisclosureFields />
              <ThriftListingFields />
              <ProductPhotosField photos={photos} />
            </form>
          </Form>
        )}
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
