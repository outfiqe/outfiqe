import {
  Badge,
  Button,
  ConfirmModal,
  FormBanner,
  SearchInput,
  Table,
  type TableColumn,
} from "@outfiqe/design-system";
import { useDebouncedValue } from "@outfiqe/hooks";
import { useState } from "react";

import type { BrandProduct } from "@/features/brand-products/api/brandProductsSchemas";
import { useBrandProducts } from "@/features/brand-products/hooks/useBrandProducts";
import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { useBrandWorkspaceAccess } from "@/features/brand-workspace/hooks/useBrandWorkspaceAccess";
import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";
import { CrmPageHeader } from "@/features/crm/components/CrmPageHeader";
import { formatDate, formatRupees } from "@/features/crm/utils/format.utils";
import { getErrorMessage } from "@/lib/errorMessages";

import { useRemoveDiscount } from "../hooks/useDiscountMutations";
import { describeDiscountSize } from "../utils/discount.utils";
import { DiscountFormModal } from "./DiscountFormModal";

const SEARCH_DEBOUNCE_MS = 300;

const BrandDiscountsPageContent = () => {
  const [searchText, setSearchText] = useState("");
  const [productBeingPriced, setProductBeingPriced] = useState<BrandProduct | null>(null);
  const [productBeingRemoved, setProductBeingRemoved] = useState<BrandProduct | null>(null);
  const search = useDebouncedValue(searchText, SEARCH_DEBOUNCE_MS).trim();
  const { can } = useBrandWorkspaceAccess();
  const canViewProducts = can(BRAND_PERMISSION.PRODUCTS_VIEW);
  const removeDiscount = useRemoveDiscount();
  const { data, isLoading, error, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useBrandProducts(search, canViewProducts);
  const products = data?.pages.flatMap((page) => page.products) ?? [];

  const columns: TableColumn<BrandProduct>[] = [
    {
      key: "product",
      header: "Product",
      render: ({ name }) => <span className="font-medium text-foreground">{name}</span>,
    },
    {
      key: "listPrice",
      header: "List price",
      render: ({ price }) => formatRupees(price),
    },
    {
      key: "sale",
      header: "Sale",
      render: ({ activeDiscount, effectivePrice }) =>
        activeDiscount ? (
          <span className="flex flex-col max-sm:items-end">
            <span className="flex items-center gap-2">
              {formatRupees(effectivePrice)}
              <Badge tone="positive" showDot={false}>
                {describeDiscountSize(activeDiscount)}
              </Badge>
            </span>
            <span className="text-xs text-muted-foreground">
              {activeDiscount.endsAt
                ? `Until ${formatDate(activeDiscount.endsAt)}`
                : "Until you remove it"}
            </span>
          </span>
        ) : (
          <span className="text-muted-foreground">No sale</span>
        ),
    },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cardRole: "actions",
      render: (product) => (
        <span className="flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            aria-label={`${product.activeDiscount ? "Edit sale for" : "Start sale for"} ${product.name}`}
            onClick={() => setProductBeingPriced(product)}
          >
            {product.activeDiscount ? "Edit" : "Start sale"}
          </Button>
          {product.activeDiscount && (
            <Button
              variant="outline"
              size="sm"
              aria-label={`Remove sale for ${product.name}`}
              onClick={() => setProductBeingRemoved(product)}
            >
              Remove
            </Button>
          )}
        </span>
      ),
    },
  ];

  return (
    <div>
      <CrmPageHeader
        title="Discounts"
        description="Put a product on sale for a while. Shoppers see the sale price next to the list price."
      />

      {canViewProducts ? (
        <>
          <SearchInput
            value={searchText}
            onValueChange={setSearchText}
            placeholder="Search products"
            className="mt-5 max-w-sm"
          />

          <div className="mt-6">
            {removeDiscount.isError && (
              <div className="mb-3">
                <FormBanner>{getBrandActionErrorMessage(removeDiscount.error)}</FormBanner>
              </div>
            )}
            {error && <FormBanner>{getErrorMessage(error)}</FormBanner>}
            {!error && (
              <Table
                caption="Product discounts"
                columns={columns}
                rows={products}
                rowKey={({ id }) => id}
                stackOnMobile
                isLoading={isLoading}
                emptyState={
                  <p className="p-6 text-sm text-muted-foreground">
                    {search ? `No products match "${search}".` : "No products to put on sale yet."}
                  </p>
                }
              />
            )}
            {hasNextPage && (
              <Button
                variant="outline"
                className="mx-auto mt-4"
                isLoading={isFetchingNextPage}
                onClick={() => void fetchNextPage()}
              >
                Load more
              </Button>
            )}
          </div>
        </>
      ) : (
        <p className="mt-6 text-sm text-muted-foreground">
          Your role can change prices but can&apos;t see the product list, so there is nothing to
          show here. Ask the workspace owner to add &quot;view products&quot; to your role.
        </p>
      )}

      {productBeingPriced && (
        <DiscountFormModal
          key={productBeingPriced.id}
          product={productBeingPriced}
          onClose={() => setProductBeingPriced(null)}
        />
      )}
      <ConfirmModal
        open={productBeingRemoved !== null}
        title="Remove this sale?"
        description={`${productBeingRemoved?.name ?? "This product"} goes back to its list price right away.`}
        confirmLabel="Remove sale"
        cancelLabel="Keep it"
        destructive
        isPending={removeDiscount.isPending}
        onConfirm={() => {
          if (!productBeingRemoved) return;
          removeDiscount.mutate(productBeingRemoved.id, {
            onSettled: () => setProductBeingRemoved(null),
          });
        }}
        onCancel={() => setProductBeingRemoved(null)}
      />
    </div>
  );
};

export const BrandDiscountsPage = () => (
  <BrandPermissionGate permission={BRAND_PERMISSION.PRICES_MANAGE}>
    <BrandDiscountsPageContent />
  </BrandPermissionGate>
);
