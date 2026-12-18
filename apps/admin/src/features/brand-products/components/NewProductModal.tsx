import { zodResolver } from "@hookform/resolvers/zod";
import {
  Button,
  Form,
  FormBanner,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Modal,
  MultiSelect,
  Select,
  Skeleton,
  Textarea,
} from "@outfiqe/design-system";
import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";

import { useSizeStandards } from "@/features/brand-size-standards/hooks/useSizeStandards";
import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";
import { getErrorMessage } from "@/lib/errorMessages";
import { FORM_VALIDATION_MODE } from "@/lib/formValidation";

import type { ProductImage } from "../api/brandProductsSchemas";
import { DISCLOSURE_FIELDS, DISCLOSURE_MAX_LENGTH } from "../constants/brandProducts.constants";
import { useAssignableProductTypes, useProductCategories } from "../hooks/useProductFormOptions";
import { useCreateProduct } from "../hooks/useProductMutations";
import { newProductFormSchema, type NewProductFormValues } from "../schemas/newProductForm.schema";
import { buildProductCreate, toNewProductFormValues, toSizeRows } from "../utils/newProduct.utils";
import { NewProductSizesField } from "./NewProductSizesField";
import { ProductImagesField } from "./ProductImagesField";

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
  const form = useForm<NewProductFormValues>({
    resolver: zodResolver(newProductFormSchema),
    mode: FORM_VALIDATION_MODE,
    defaultValues: toNewProductFormValues(),
  });
  const { fields: sizeFields, replace: replaceSizes } = useFieldArray({
    control: form.control,
    name: "sizes",
  });

  const optionsError = productTypes.error ?? categories.error ?? sizeStandards.error;
  const areOptionsLoading =
    productTypes.isLoading || categories.isLoading || sizeStandards.isLoading;
  const hasNoSizeStandards = sizeStandards.data?.length === 0;

  const submitNewProduct = form.handleSubmit((values) =>
    createProduct.mutate(buildProductCreate({ values, images }), { onSuccess: onClose }),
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

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem className="mt-0 space-y-1.5">
                    <FormLabel>Name</FormLabel>
                    <FormControl>
                      <Input autoComplete="off" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="price"
                render={({ field }) => (
                  <FormItem className="mt-0 space-y-1.5">
                    <FormLabel>Price (Rs.)</FormLabel>
                    <FormControl>
                      <Input inputMode="numeric" autoComplete="off" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem className="mt-0 space-y-1.5">
                  <FormLabel>Product type</FormLabel>
                  <FormControl>
                    <Select {...field}>
                      <option value="">Choose a type</option>
                      {productTypes.data?.map(({ slug, label }) => (
                        <option key={slug} value={slug}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="categories"
              render={({ field }) => (
                <FormItem className="mt-0 space-y-1.5">
                  <FormLabel>Categories</FormLabel>
                  <FormControl>
                    <MultiSelect
                      options={(categories.data ?? []).map(({ slug, name }) => ({
                        value: slug,
                        label: name,
                      }))}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Add a category…"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="sizeStandardId"
              render={({ field }) => (
                <FormItem className="mt-0 space-y-1.5">
                  <FormLabel>Size standard</FormLabel>
                  <FormControl>
                    <Select
                      {...field}
                      onChange={(event) => {
                        field.onChange(event);
                        replaceSizes(
                          toSizeRows(
                            sizeStandards.data?.find(({ id }) => id === event.target.value),
                          ),
                        );
                      }}
                    >
                      <option value="">Choose a size standard</option>
                      {sizeStandards.data?.map(({ id, name }) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </Select>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {sizeFields.length > 0 && <NewProductSizesField form={form} sizeFields={sizeFields} />}

            {DISCLOSURE_FIELDS.map(({ name, label, isMultiline }) => (
              <FormField
                key={name}
                control={form.control}
                name={name}
                render={({ field }) => {
                  const Field = isMultiline ? Textarea : Input;
                  return (
                    <FormItem className="mt-0 space-y-1.5">
                      <FormLabel>{label}</FormLabel>
                      <FormControl>
                        <Field maxLength={DISCLOSURE_MAX_LENGTH[name]} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  );
                }}
              />
            ))}

            <ProductImagesField images={images} onChange={setImages} />
          </form>
        </Form>
      )}
    </Modal>
  );
};
