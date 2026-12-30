import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteInput,
  AutocompleteItem,
  Skeleton,
} from "@outfiqe/design-system";
import { useDebouncedValue } from "@outfiqe/hooks";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";

import { productSearchApi, type ProductSummary } from "@/lib/productSearchApi";

const PRODUCT_SEARCH_DEBOUNCE_MS = 300;
const SEARCH_SKELETON_COUNT = 4;

type ProductSelectorProps = {
  heading: string;
  selectedProducts: ProductSummary[];
  onChange: (products: ProductSummary[]) => void;
  maxProducts?: number;
};

export const ProductSelector = ({
  heading,
  selectedProducts,
  onChange,
  maxProducts,
}: ProductSelectorProps) => {
  const searchInputId = useId();
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, PRODUCT_SEARCH_DEBOUNCE_MS).trim();
  const isSearching = debouncedQuery.length > 0;

  const search = useQuery({
    queryKey: ["product-search", debouncedQuery],
    queryFn: () => productSearchApi.search(debouncedQuery),
    enabled: isSearching,
  });

  const selectedIds = new Set(selectedProducts.map(({ id }) => id));
  const availableProducts = search.data?.filter(({ id }) => !selectedIds.has(id)) ?? [];
  const isFull = maxProducts !== undefined && selectedProducts.length >= maxProducts;

  const addProduct = (product: ProductSummary) => {
    if (isFull) return;
    onChange([...selectedProducts, product]);
  };

  const removeProduct = (productId: string) =>
    onChange(selectedProducts.filter(({ id }) => id !== productId));

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
          {heading} ({selectedProducts.length})
        </h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {selectedProducts.length === 0 && (
            <p className="text-sm text-muted-foreground">No products added yet.</p>
          )}
          {selectedProducts.map(({ id, name, price }) => (
            <span
              key={id}
              className="flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-xs text-foreground"
            >
              {`${name} · Rs. ${price.toLocaleString()}`}
              <button
                type="button"
                onClick={() => removeProduct(id)}
                aria-label={`Remove ${name}`}
                className="cursor-pointer text-muted-foreground hover:text-destructive"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      </div>

      {isFull ? (
        <p className="text-xs text-muted-foreground">
          That is the most you can add. Remove one to choose another.
        </p>
      ) : (
        <div>
          <label htmlFor={searchInputId} className="text-xs text-muted-foreground">
            Search products to add
          </label>
          <Autocomplete closeOnSelect={false}>
            <AutocompleteInput
              id={searchInputId}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by product name"
              className="mt-1.5"
            />

            {isSearching && (
              <AutocompleteContent className="mt-2">
                {search.isLoading &&
                  Array.from({ length: SEARCH_SKELETON_COUNT }).map((_, index) => (
                    <Skeleton key={index} className="h-9 rounded-md" />
                  ))}

                {search.isError && (
                  <p role="alert" className="px-2 py-4 text-center text-xs text-destructive">
                    Search didn&apos;t work. Try again.
                  </p>
                )}

                {search.isSuccess && availableProducts.length === 0 && (
                  <p className="px-2 py-4 text-center text-xs text-muted-foreground">
                    No products found for &ldquo;{debouncedQuery}&rdquo;
                  </p>
                )}

                {availableProducts.map((product) => (
                  <AutocompleteItem
                    key={product.id}
                    value={product.id}
                    onSelect={() => addProduct(product)}
                  >
                    <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                      {product.name}
                      <span className="ml-2 text-xs text-muted-foreground">
                        {product.brand} · Rs. {product.price.toLocaleString()}
                      </span>
                    </span>
                  </AutocompleteItem>
                ))}
              </AutocompleteContent>
            )}
          </Autocomplete>
        </div>
      )}
    </div>
  );
};
