import { zodResolver } from "@hookform/resolvers/zod";
import { Button, FormBanner, Input, Label, Modal, Textarea } from "@outfiqe/design-system";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";

import { FieldErrorMessage } from "@/components/FieldErrorMessage";
import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";
import { FORM_VALIDATION_MODE } from "@/lib/formValidation";

import type { BrandProduct, ProductImage } from "../api/brandProductsSchemas";
import {
  DISCLOSURE_FIELDS,
  DISCLOSURE_MAX_LENGTH,
  PRODUCT_PRICE_LOCKED_MESSAGE,
} from "../constants/brandProducts.constants";
import { useUpdateProduct } from "../hooks/useProductMutations";
import {
  productEditFormSchema,
  type ProductEditFormValues,
} from "../schemas/productEditForm.schema";
import {
  buildProductUpdate,
  toProductEditFormValues,
  toSavedProductImages,
} from "../utils/productEdit.utils";
import { ProductImagesField } from "./ProductImagesField";

type EditProductModalProps = {
  product: BrandProduct;
  canChangePrice: boolean;
  onClose: () => void;
};

export const EditProductModal = ({ product, canChangePrice, onClose }: EditProductModalProps) => {
  const updateProduct = useUpdateProduct(product.id);
  const [images, setImages] = useState<ProductImage[]>(() => toSavedProductImages(product));
  const formId = useId();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ProductEditFormValues>({
    resolver: zodResolver(productEditFormSchema),
    mode: FORM_VALIDATION_MODE,
    defaultValues: toProductEditFormValues(product),
  });

  const submitProductEdit = handleSubmit((values) => {
    const update = buildProductUpdate({ product, values, images, canChangePrice });
    if (Object.keys(update).length === 0) {
      onClose();
      return;
    }
    updateProduct.mutate(update, { onSuccess: onClose });
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Edit product"
      description={product.name}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} isLoading={updateProduct.isPending}>
            Save changes
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={(event) => void submitProductEdit(event)} className="space-y-4">
        {updateProduct.isError && (
          <FormBanner>{getBrandActionErrorMessage(updateProduct.error)}</FormBanner>
        )}

        <div>
          <Label htmlFor={`${formId}-name`}>Name</Label>
          <Input id={`${formId}-name`} aria-invalid={Boolean(errors.name)} {...register("name")} />
          <FieldErrorMessage message={errors.name?.message} />
        </div>

        <div>
          <Label htmlFor={`${formId}-price`}>Price (Rs.)</Label>
          <Input
            id={`${formId}-price`}
            inputMode="numeric"
            readOnly={!canChangePrice}
            aria-invalid={Boolean(errors.price)}
            aria-describedby={canChangePrice ? undefined : `${formId}-price-note`}
            {...register("price")}
          />
          {!canChangePrice && (
            <p id={`${formId}-price-note`} className="mt-1.5 text-xs text-muted-foreground">
              {PRODUCT_PRICE_LOCKED_MESSAGE}
            </p>
          )}
          <FieldErrorMessage message={errors.price?.message} />
        </div>

        {DISCLOSURE_FIELDS.map(({ name, label, isMultiline }) => {
          const fieldId = `${formId}-${name}`;
          const Field = isMultiline ? Textarea : Input;
          return (
            <div key={name}>
              <Label htmlFor={fieldId}>{label}</Label>
              <Field
                id={fieldId}
                maxLength={DISCLOSURE_MAX_LENGTH[name]}
                aria-invalid={Boolean(errors[name])}
                {...register(name)}
              />
              <FieldErrorMessage message={errors[name]?.message} />
            </div>
          );
        })}

        <ProductImagesField images={images} onChange={setImages} />
      </form>
    </Modal>
  );
};
