import {
  Button,
  FormBanner,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Select,
  Skeleton,
} from "@outfiqe/design-system";
import { useFieldArray, useFormContext } from "react-hook-form";

import { useSizeStandards } from "@/features/brand-size-standards/hooks/useSizeStandards";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { useBrandWorkspaceAccess } from "@/features/brand-workspace/hooks/useBrandWorkspaceAccess";
import { getErrorMessage } from "@/lib/errorMessages";

import type { ProductFormValues } from "../schemas/productForm.schema";
import { toSizeRows } from "../utils/productSizes.utils";
import { FabricStretchField } from "./FabricStretchField";
import { ProductSizesField } from "./ProductSizesField";

type ProductSizesSectionProps = {
  supportsFitRanges: boolean;
  onCreateSizeStandard: () => void;
};

const ASK_TO_CREATE_FIRST_MESSAGE = "Ask someone who can edit products to create one.";
const ASK_TO_CREATE_ANOTHER_MESSAGE =
  "Need another size standard? Ask someone who can edit products.";

export const ProductSizesSection = ({
  supportsFitRanges,
  onCreateSizeStandard,
}: ProductSizesSectionProps) => {
  const { can } = useBrandWorkspaceAccess();
  const canCreateSizeStandards = can(BRAND_PERMISSION.PRODUCTS_EDIT);
  const { control } = useFormContext<ProductFormValues>();
  const { data: sizeStandards, isLoading, error, refetch } = useSizeStandards();
  const { fields: sizeFields, replace: replaceSizes } = useFieldArray({ control, name: "sizes" });

  if (isLoading) return <Skeleton className="h-11 w-full" />;

  if (error) {
    return (
      <div className="space-y-2">
        <FormBanner>{getErrorMessage(error)}</FormBanner>
        <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  if (sizeStandards?.length === 0) {
    return (
      <FormBanner>
        You need a size standard first.{" "}
        {canCreateSizeStandards ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={onCreateSizeStandard}
          >
            Create size standard
          </Button>
        ) : (
          ASK_TO_CREATE_FIRST_MESSAGE
        )}
      </FormBanner>
    );
  }

  return (
    <div className="space-y-4">
      <FormField
        control={control}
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
                    toSizeRows(sizeStandards?.find(({ id }) => id === event.target.value)),
                  );
                }}
              >
                <option value="">Choose a size standard</option>
                {sizeStandards?.map(({ id, name }) => (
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

      {canCreateSizeStandards ? (
        <Button type="button" variant="outline" size="sm" onClick={onCreateSizeStandard}>
          New size standard
        </Button>
      ) : (
        <p className="text-xs text-muted-foreground">{ASK_TO_CREATE_ANOTHER_MESSAGE}</p>
      )}

      {sizeFields.length > 0 && (
        <ProductSizesField sizeFields={sizeFields} supportsFitRanges={supportsFitRanges} />
      )}

      {supportsFitRanges && (
        <FormField
          control={control}
          name="isStretchable"
          render={({ field }) => (
            <FabricStretchField value={field.value} onChange={field.onChange} />
          )}
        />
      )}
    </div>
  );
};
