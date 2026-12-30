import { Button } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { ProductSelector } from "@/components/ProductSelector";
import type { ProductSummary } from "@/lib/productSearchApi";

import { collectionsApi } from "../api/collectionsApi";
import type { Collection } from "../api/collectionsSchemas";

type ProductPickerProps = {
  collection: Collection;
  onClose: () => void;
};

export const ProductPicker = ({ collection, onClose }: ProductPickerProps) => {
  const [editedProducts, setEditedProducts] = useState<ProductSummary[] | null>(null);

  const current = useQuery({
    queryKey: ["collection-products", collection.id],
    queryFn: () => collectionsApi.listProducts(collection.id),
  });

  const save = useApiMutation({
    mutationFn: (productIds: string[]) => collectionsApi.setProducts(collection.id, productIds),
    invalidateKeys: [["admin-collections"], ["collection-products", collection.id]],
    onSuccess: () => onClose(),
  });

  const selectedProducts = editedProducts ?? current.data ?? [];

  return (
    <div className="mt-3 space-y-4 rounded-xl border border-border bg-background p-4">
      <ProductSelector
        heading="In this collection"
        selectedProducts={selectedProducts}
        onChange={setEditedProducts}
      />

      <div className="flex items-center gap-3">
        <Button
          onClick={() => save.mutate(selectedProducts.map(({ id }) => id))}
          isLoading={save.isPending}
          disabled={!current.isSuccess}
        >
          Save products
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </div>
  );
};
