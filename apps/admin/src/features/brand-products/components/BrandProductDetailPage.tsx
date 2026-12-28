import { BrandProductDetail } from "@outfiqe/components";
import { Button, FormBanner, Skeleton } from "@outfiqe/design-system";
import { useNavigate } from "@tanstack/react-router";

import { BackLink } from "@/components/BackLink";
import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { ApiClientError } from "@/lib/apiClient";
import { getErrorMessage } from "@/lib/errorMessages";
import { buildPublicProductUrl } from "@/lib/mainSiteUrl";

import { PRODUCT_STATUS } from "../api/brandProductsSchemas";
import { useBrandProduct } from "../hooks/useBrandProduct";
import { useBrandProductActions } from "../hooks/useBrandProductActions";
import { BrandProductActionModals } from "./BrandProductActionModals";

const NOT_FOUND_STATUS = 404;

const DetailSkeleton = () => (
  <div role="status" aria-label="Loading product" className="grid gap-8 lg:grid-cols-[2fr_3fr]">
    <Skeleton className="aspect-square w-full rounded-2xl" />
    <div className="space-y-4">
      <Skeleton className="h-8 w-2/3 rounded-lg" />
      <Skeleton className="h-24 w-full rounded-2xl" />
      <Skeleton className="h-40 w-full rounded-2xl" />
    </div>
  </div>
);

const ProductNotFound = () => (
  <div className="rounded-2xl border border-dashed border-border p-8 text-center">
    <h1 className="font-display text-lg font-bold text-foreground">Product not found</h1>
    <p className="mt-1 text-sm text-muted-foreground">
      It may have been deleted, or it belongs to another brand.
    </p>
  </div>
);

const BrandProductDetailContent = ({ productId }: { productId: string }) => {
  const navigate = useNavigate();
  const { data: product, isLoading, error, refetch } = useBrandProduct(productId);
  const { productAction, closeAction, buildActions, takesSizeChart, isMissingSizeChart } =
    useBrandProductActions();
  const isNotFound = error instanceof ApiClientError && error.status === NOT_FOUND_STATUS;

  return (
    <div>
      <BackLink to="/brand/products">All products</BackLink>

      <div className="mt-4 space-y-4">
        {isLoading && <DetailSkeleton />}
        {isNotFound && <ProductNotFound />}
        {error && !isNotFound && (
          <div className="space-y-2">
            <FormBanner>{getErrorMessage(error)}</FormBanner>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        )}
        {product && !isNotFound && (
          <BrandProductDetail
            ImageComponent={brandPlatformComponents.ImageComponent}
            product={product}
            takesSizeChart={takesSizeChart(product)}
            isMissingSizeChart={isMissingSizeChart(product)}
            actions={buildActions(product)}
            publicPageLink={
              product.status === PRODUCT_STATUS.APPROVED && (
                <a
                  href={buildPublicProductUrl(product.id)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-medium text-primary-strong underline-offset-4 hover:underline"
                >
                  See it on Outfiqe
                </a>
              )
            }
          />
        )}
      </div>

      <BrandProductActionModals
        productAction={productAction}
        onClose={closeAction}
        onDeleted={() => void navigate({ to: "/brand/products" })}
      />
    </div>
  );
};

export const BrandProductDetailPage = ({ productId }: { productId: string }) => (
  <BrandPermissionGate permission={BRAND_PERMISSION.PRODUCTS_VIEW}>
    <BrandProductDetailContent productId={productId} />
  </BrandPermissionGate>
);
