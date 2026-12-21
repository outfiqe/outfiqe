import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Form, FormBanner, Modal, Skeleton } from "@outfiqe/design-system";
import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { useSizeStandards } from "@/features/brand-size-standards/hooks/useSizeStandards";
import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";
import { ApiClientError } from "@/lib/apiClient";
import { getErrorMessage } from "@/lib/errorMessages";
import { FORM_VALIDATION_MODE } from "@/lib/formValidation";

import type { ProductImage } from "../api/brandProductsSchemas";
import {
  MISSING_PRODUCT_DETAILS_CODE,
  REQUIRED_DISCLOSURE_FIELDS,
} from "../constants/brandProducts.constants";
import { useAssignableProductTypes, useProductCategories } from "../hooks/useProductFormOptions";
import { useCreateProduct } from "../hooks/useProductMutations";
import { buildProductFormSchema, type ProductFormValues } from "../schemas/productForm.schema";
import { buildProductCreate, toNewProductFormValues } from "../utils/newProduct.utils";
import { clearFitRanges, toFitTypeSlugs } from "../utils/productSizes.utils";
import { ProductBasicsFields } from "./ProductBasicsFields";
import { ProductCategoriesField } from "./ProductCategoriesField";
import { ProductDisclosureFields } from "./ProductDisclosureFields";
import { ProductImagesField } from "./ProductImagesField";
import { ProductSizesSection } from "./ProductSizesSection";
import { ProductTypeField } from "./ProductTypeField";
import { ThriftListingFields } from "./ThriftListingFields";

type NewProductModalProps = {
  onClose: () => void;
};

export const NewProductModal = ({ onClose }: NewProductModalProps) => {
  const formId = useId();
  const [images, setImages] = useState<ProductImage[]>([]);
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

  const optionsError = productTypes.error ?? categories.error ?? sizeStandards.error;
  const areOptionsLoading =
    productTypes.isLoading || categories.isLoading || sizeStandards.isLoading;
  const hasNoSizeStandards = sizeStandards.data?.length === 0;

  const dropFitDataThatNoLongerApplies = (nextType: string) => {
    if (fitTypeSlugs.has(nextType)) return;
    form.setValue("isStretchable", null);
    form.setValue("sizes", clearFitRanges(form.getValues("sizes")));
  };

  const pointOutMissingDetails = (error: unknown, values: ProductFormValues) => {
    if (!(error instanceof ApiClientError) || error.code !== MISSING_PRODUCT_DETAILS_CODE) return;
    REQUIRED_DISCLOSURE_FIELDS.filter((name) => !values[name]).forEach((name, position) =>
      form.setError(name, { message: error.message }, { shouldFocus: position === 0 }),
    );
  };

  const submitNewProduct = form.handleSubmit((values) =>
    createProduct.mutate(buildProductCreate({ values, images, supportsFitRanges }), {
      onSuccess: onClose,
      onError: (error) => pointOutMissingDetails(error, values),
    }),
  );

  return (
    <Modal
      open
      onClose={onClose}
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
            isLoading={createProduct.isPending}
            disabled={areOptionsLoading || Boolean(optionsError) || hasNoSizeStandards}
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
      {hasNoSizeStandards && (
        <FormBanner>
          You need a size standard before adding a product.{" "}
          <Link to="/brand/size-standards" className="font-medium underline underline-offset-4">
            Create one
          </Link>
        </FormBanner>
      )}

      {!areOptionsLoading && !optionsError && !hasNoSizeStandards && (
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
            <ProductCategoriesField categories={categories.data ?? []} />
            <ProductSizesSection supportsFitRanges={supportsFitRanges} />
            <ProductDisclosureFields />
            <ThriftListingFields />
            <ProductImagesField images={images} onChange={setImages} />
          </form>
        </Form>
      )}
    </Modal>
  );
};
