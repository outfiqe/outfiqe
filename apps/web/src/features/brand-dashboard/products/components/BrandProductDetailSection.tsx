"use client";

import { BrandProductDetail } from "@outfiqe/components";
import { Button, Skeleton } from "@outfiqe/design-system";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { BackLink } from "@/components/BackLink";
import { brandPlatformComponents } from "@/shared/components/brandPlatformComponents";
import { ApiClientError } from "@/shared/lib/apiClient";
import { getErrorMessage } from "@/shared/lib/errorMessages";

import { useBrandProduct } from "../hooks/useBrandProduct";
import { useBrandProductActions } from "../hooks/useBrandProductActions";
import { BrandProductActionModals } from "./BrandProductActionModals";

const NOT_FOUND_STATUS = 404;
const PRODUCTS_PATH = "/products";

const isProductNotFound = (error: unknown): boolean =>
  error instanceof ApiClientError && error.status === NOT_FOUND_STATUS;

export const BrandProductDetailSkeleton = () => (
  <div role="status" aria-label="Loading product" className="grid gap-8 lg:grid-cols-[2fr_3fr]">
    <Skeleton className="aspect-square w-full rounded-2xl" />
    <div className="space-y-4">
      <Skeleton className="h-8 w-2/3 rounded-lg" />
      <Skeleton className="h-5 w-32 rounded-lg" />
      <Skeleton className="h-40 w-full rounded-2xl" />
    </div>
  </div>
);

export const BrandProductDetailSection = ({ productId }: { productId: string }) => {
  const router = useRouter();
  const { data: product, isPending, error, refetch } = useBrandProduct(productId);
  const { activeAction, closeAction, actionsFor, takesSizeChart, isMissingSizeChart } =
    useBrandProductActions();

  const renderProduct = () => {
    if (product) {
      return (
        <BrandProductDetail
          ImageComponent={brandPlatformComponents.ImageComponent}
          product={product}
          isMissingSizeChart={isMissingSizeChart(product)}
          takesSizeChart={takesSizeChart(product)}
          actions={actionsFor(product)}
          publicPageLink={
            product.status === "APPROVED" ? (
              <Link
                href={`/product/${product.id}`}
                className="text-sm font-medium text-primary-strong underline-offset-4 hover:underline"
              >
                View product page
              </Link>
            ) : undefined
          }
        />
      );
    }
    if (isPending) return <BrandProductDetailSkeleton />;

    const isNotFound = isProductNotFound(error);
    return (
      <div className="rounded-2xl border border-dashed border-border p-10 text-center">
        <p className="text-sm text-muted-foreground">
          {isNotFound
            ? "We couldn't find this product. It may have been deleted."
            : `Couldn't load this product. ${getErrorMessage(error)}`}
        </p>
        {!isNotFound && (
          <Button variant="outline" size="sm" className="mt-3" onClick={() => void refetch()}>
            Try again
          </Button>
        )}
      </div>
    );
  };

  return (
    <div>
      <BackLink href={PRODUCTS_PATH}>All products</BackLink>
      <div className="mt-4">{renderProduct()}</div>
      <BrandProductActionModals
        activeAction={activeAction}
        onClose={closeAction}
        onDeleted={() => router.replace(PRODUCTS_PATH)}
      />
    </div>
  );
};
