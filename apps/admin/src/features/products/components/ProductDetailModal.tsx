import {
  PRODUCT_STATUS_DESCRIPTION,
  SizeChartTable,
  StatusBadge,
  StretchBadge,
} from "@outfiqe/components";
import { Button, Modal } from "@outfiqe/design-system";
import {
  formatDate,
  formatRupees,
  type ProductAudience,
  THRIFT_CONDITION_LABEL,
} from "@outfiqe/utils";

import type { Product } from "../api/productsSchemas";
import { ProductAudienceLabel } from "./ProductAudienceLabel";

type ProductDetailModalProps = {
  product: Product;
  onClose: () => void;
  onApprove: () => void;
  onReject: () => void;
  onLabelAudience: (audience: ProductAudience) => void;
  isMutating: boolean;
  canReview: boolean;
};

export const ProductDetailModal = ({
  product,
  onClose,
  onApprove,
  onReject,
  onLabelAudience,
  isMutating,
  canReview,
}: ProductDetailModalProps) => {
  const {
    name,
    imageUrl,
    status,
    lowStock,
    brand,
    price,
    productType,
    categories,
    audience,
    isThrift,
    thriftConditionRating,
    thriftConditionNotes,
    createdAt,
    sizes,
    isStretchable,
  } = product;
  const hasMissingRange = sizes.some(({ fitRange }) => fitRange === null);

  return (
    <Modal
      open
      onClose={onClose}
      ariaLabel={name}
      className="h-dvh max-h-dvh rounded-none sm:h-auto sm:max-h-[85vh] sm:max-w-3xl sm:rounded-2xl"
    >
      <div className="-mx-6 -my-5 flex flex-col sm:h-[32rem] sm:flex-row">
        {imageUrl ? (
          <div
            className="aspect-square shrink-0 border-b border-border bg-muted bg-cover bg-center sm:aspect-auto sm:h-full sm:w-1/2 sm:border-b-0 sm:border-r"
            style={{ backgroundImage: `url(${imageUrl})` }}
          />
        ) : (
          <div className="flex aspect-square shrink-0 items-center justify-center border-b border-border bg-muted text-sm text-muted-foreground sm:aspect-auto sm:h-full sm:w-1/2 sm:border-b-0 sm:border-r">
            No image
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-bold text-foreground">{name}</h2>
            <StatusBadge {...PRODUCT_STATUS_DESCRIPTION[status]} />
            {lowStock && <StatusBadge label="Low stock" tone="negative" />}
          </div>

          <p className="mt-1 text-sm text-muted-foreground">{brand.name}</p>
          <p className="mt-3 font-display text-xl font-bold text-foreground">
            {formatRupees(price)}
          </p>

          <p className="mt-3 text-sm text-muted-foreground">
            {productType.label} &middot; {categories.join(", ")}
          </p>

          <ProductAudienceLabel
            audience={audience}
            canChange={canReview}
            isSaving={isMutating}
            onChange={onLabelAudience}
          />

          {productType.supportsFitRanges && sizes.length > 0 && (
            <section aria-labelledby="review-size-chart-heading" className="mt-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3
                  id="review-size-chart-heading"
                  className="text-sm font-semibold text-foreground"
                >
                  Size chart
                </h3>
                <StretchBadge isStretchable={isStretchable} />
              </div>
              {hasMissingRange && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Some sizes have no height and weight range yet.
                </p>
              )}
              <SizeChartTable sizes={sizes} caption={`Size chart for ${name}`} className="mt-2" />
            </section>
          )}

          {isThrift && (
            <div className="mt-3 rounded-lg bg-thrift/10 p-3">
              <span className="rounded-full bg-thrift/10 text-[11px] font-bold uppercase tracking-wide text-thrift-strong">
                Thrift
                {thriftConditionRating && ` · ${THRIFT_CONDITION_LABEL[thriftConditionRating]}`}
              </span>
              {thriftConditionNotes && (
                <p className="mt-1.5 text-sm text-foreground">{thriftConditionNotes}</p>
              )}
            </div>
          )}

          <p className="mt-4 text-xs text-muted-foreground">Submitted {formatDate(createdAt)}</p>

          {canReview && status === "PENDING" && (
            <div className="mt-auto flex gap-2 pt-4">
              <Button onClick={onApprove} disabled={isMutating}>
                Approve
              </Button>
              <Button variant="outline" onClick={onReject} disabled={isMutating}>
                Reject
              </Button>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
