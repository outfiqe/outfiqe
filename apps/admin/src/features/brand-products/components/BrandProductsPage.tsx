import {
  Badge,
  Button,
  FormBanner,
  SearchInput,
  Table,
  type TableColumn,
} from "@outfiqe/design-system";
import { useDebouncedValue } from "@outfiqe/hooks";
import { useState } from "react";

import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { useBrandWorkspaceAccess } from "@/features/brand-workspace/hooks/useBrandWorkspaceAccess";
import { CrmPageHeader } from "@/features/crm/components/CrmPageHeader";
import { formatRupees } from "@/features/crm/utils/format.utils";
import { getErrorMessage } from "@/lib/errorMessages";

import { type BrandProduct, PRODUCT_STATUS } from "../api/brandProductsSchemas";
import { useBrandProducts } from "../hooks/useBrandProducts";
import { useAssignableProductTypes } from "../hooks/useProductFormOptions";
import { useProductUploadReadiness } from "../hooks/useProductUploadReadiness";
import { countTotalStock } from "../utils/productEdit.utils";
import { toFitTypeSlugs } from "../utils/productSizes.utils";
import { DeleteProductModal } from "./DeleteProductModal";
import { EditProductModal } from "./EditProductModal";
import { NewProductModal } from "./NewProductModal";
import { ProductRowActions } from "./ProductRowActions";
import { ProductUploadNotices } from "./ProductUploadNotices";
import { SizeChartModal } from "./SizeChartModal";
import { StockModal } from "./StockModal";

const SEARCH_DEBOUNCE_MS = 300;
const SINGLE_PRODUCT_COUNT = 1;

const describeListedCount = (loadedCount: number, hasMoreProducts: boolean): string => {
  if (hasMoreProducts) return `Showing the first ${loadedCount} products`;
  return `${loadedCount} product${loadedCount === SINGLE_PRODUCT_COUNT ? "" : "s"} listed`;
};

const STATUS_LABEL: Record<BrandProduct["status"], string> = {
  [PRODUCT_STATUS.PENDING]: "In review",
  [PRODUCT_STATUS.APPROVED]: "Live",
  [PRODUCT_STATUS.REJECTED]: "Rejected",
};

const STATUS_TONE: Record<BrandProduct["status"], "neutral" | "positive" | "negative"> = {
  [PRODUCT_STATUS.PENDING]: "neutral",
  [PRODUCT_STATUS.APPROVED]: "positive",
  [PRODUCT_STATUS.REJECTED]: "negative",
};

type ProductAction = {
  kind: "edit" | "stock" | "sizeChart" | "delete";
  product: BrandProduct;
};

const isMissingSizeChart = ({ isThrift, sizes }: BrandProduct): boolean =>
  !isThrift && sizes.some(({ fitRange }) => fitRange === null);

const BrandProductsPageContent = () => {
  const [searchText, setSearchText] = useState("");
  const [productAction, setProductAction] = useState<ProductAction | null>(null);
  const [isAddingProduct, setIsAddingProduct] = useState(false);
  const search = useDebouncedValue(searchText, SEARCH_DEBOUNCE_MS).trim();
  const { can } = useBrandWorkspaceAccess();
  const canCreateProducts = can(BRAND_PERMISSION.PRODUCTS_CREATE);
  const canEditProducts = can(BRAND_PERMISSION.PRODUCTS_EDIT);
  const canManageStock = can(BRAND_PERMISSION.STOCK_MANAGE);
  const uploadReadiness = useProductUploadReadiness();
  const { data, isLoading, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useBrandProducts(search);
  const products = data?.pages.flatMap((page) => page.products) ?? [];
  const productTypes = useAssignableProductTypes(canEditProducts);
  const fitTypeSlugs = toFitTypeSlugs(productTypes.data);
  const closeAction = () => setProductAction(null);

  const columns: TableColumn<BrandProduct>[] = [
    {
      key: "product",
      header: "Product",
      render: (product) => {
        const { name, imageUrl, type } = product;
        return (
          <span className="flex items-center gap-3 max-sm:flex-wrap">
            <span
              aria-hidden
              className="size-10 shrink-0 rounded-md border border-border bg-muted bg-cover bg-center"
              style={imageUrl ? { backgroundImage: `url(${imageUrl})` } : undefined}
            />
            <span className="font-medium text-foreground">{name}</span>
            {fitTypeSlugs.has(type) && isMissingSizeChart(product) && (
              <Badge showDot={false}>Add size chart</Badge>
            )}
          </span>
        );
      },
    },
    {
      key: "price",
      header: "Price",
      render: ({ price, effectivePrice }) =>
        effectivePrice < price ? (
          <span>
            {formatRupees(effectivePrice)}{" "}
            <span className="text-xs text-muted-foreground line-through">
              {formatRupees(price)}
            </span>
          </span>
        ) : (
          formatRupees(price)
        ),
    },
    {
      key: "stock",
      header: "Stock",
      render: ({ sizes, lowStock, isSoldOut }) => (
        <span className="flex items-center gap-2">
          {countTotalStock(sizes).toLocaleString()}
          {isSoldOut && (
            <Badge tone="negative" showDot={false}>
              Sold out
            </Badge>
          )}
          {lowStock && !isSoldOut && <Badge showDot={false}>Low</Badge>}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: ({ status }) => (
        <Badge tone={STATUS_TONE[status]} showDot={false}>
          {STATUS_LABEL[status]}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cardRole: "actions",
      render: (product) => {
        const openAction = (kind: ProductAction["kind"]) => () =>
          setProductAction({ kind, product });
        return (
          <ProductRowActions
            productName={product.name}
            onEdit={canEditProducts ? openAction("edit") : undefined}
            onAdjustStock={canManageStock ? openAction("stock") : undefined}
            onEditSizeChart={
              canEditProducts && fitTypeSlugs.has(product.type)
                ? openAction("sizeChart")
                : undefined
            }
            onDelete={canEditProducts ? openAction("delete") : undefined}
          />
        );
      },
    },
  ];

  return (
    <div>
      <CrmPageHeader
        title="Products"
        description="Your catalogue. Add products, edit details and photos, and keep stock up to date."
        actions={
          canCreateProducts ? (
            <Button
              disabled={uploadReadiness.isUploadBlocked}
              onClick={() => setIsAddingProduct(true)}
            >
              New product
            </Button>
          ) : undefined
        }
      />

      <ProductUploadNotices {...uploadReadiness} />

      <SearchInput
        value={searchText}
        onValueChange={setSearchText}
        placeholder="Search products"
        className="mt-5 max-w-sm"
      />

      <div className="mt-6">
        {error && (
          <div className="space-y-2">
            <FormBanner>{getErrorMessage(error)}</FormBanner>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        )}
        {data && !error && (
          <p className="mb-3 text-sm text-muted-foreground">
            {describeListedCount(products.length, hasNextPage)}
          </p>
        )}
        {!error && (
          <Table
            caption="Products"
            columns={columns}
            rows={products}
            rowKey={({ id }) => id}
            stackOnMobile
            isLoading={isLoading}
            emptyState={
              <p className="p-6 text-sm text-muted-foreground">
                {search
                  ? `No products match "${search}".`
                  : `No products yet.${canCreateProducts ? " Add your first one with New product." : ""}`}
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

      {isAddingProduct && <NewProductModal onClose={() => setIsAddingProduct(false)} />}
      {productAction?.kind === "edit" && (
        <EditProductModal
          product={productAction.product}
          canChangePrice={can(BRAND_PERMISSION.PRICES_MANAGE)}
          canChangeType={canManageStock}
          onClose={closeAction}
        />
      )}
      {productAction?.kind === "stock" && (
        <StockModal product={productAction.product} onClose={closeAction} />
      )}
      {productAction?.kind === "sizeChart" && (
        <SizeChartModal product={productAction.product} onClose={closeAction} />
      )}
      {productAction?.kind === "delete" && (
        <DeleteProductModal product={productAction.product} onClose={closeAction} />
      )}
    </div>
  );
};

export const BrandProductsPage = () => (
  <BrandPermissionGate permission={BRAND_PERMISSION.PRODUCTS_VIEW}>
    <BrandProductsPageContent />
  </BrandPermissionGate>
);
