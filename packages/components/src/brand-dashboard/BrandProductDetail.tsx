import { Button, Table, type TableColumn } from "@outfiqe/design-system";
import { formatDate, PRODUCT_AUDIENCE_LABEL } from "@outfiqe/utils";
import type { ReactNode } from "react";

import { formatHeightRange, formatWeightRange } from "../size-chart/sizeChart.utils";
import { StretchBadge } from "../size-chart/StretchBadge";
import type { BrandPlatformComponents, BrandProductDetailProduct } from "./brandDashboard.types";
import { describeDiscountSize } from "./brandDashboard.utils";
import type { BrandProductActions } from "./BrandProductActionsMenu";
import { BrandProductBadges } from "./BrandProductBadges";
import { BrandProductImage } from "./BrandProductImage";
import { BrandProductPrice } from "./BrandProductPrice";

const MAIN_IMAGE_SIZES = "(min-width: 1024px) 40vw, 100vw";
const THUMBNAIL_SIZES = "96px";

type ProductSize = BrandProductDetailProduct["sizes"][number];

const SIZE_COLUMNS: TableColumn<ProductSize>[] = [
  {
    key: "size",
    header: "Size",
    render: ({ label }) => <span className="font-semibold text-foreground">{label}</span>,
  },
  { key: "stock", header: "In stock", render: ({ stock }) => stock.toLocaleString() },
];

const FIT_COLUMNS: TableColumn<ProductSize>[] = [
  { key: "height", header: "Height (cm)", render: ({ fitRange }) => formatHeightRange(fitRange) },
  { key: "weight", header: "Weight (kg)", render: ({ fitRange }) => formatWeightRange(fitRange) },
];

const DetailSection = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h2 className="font-display text-lg font-bold text-foreground">{title}</h2>
    <div className="mt-2 text-sm text-muted-foreground">{children}</div>
  </section>
);

type BrandProductDetailProps = Pick<BrandPlatformComponents, "ImageComponent"> & {
  product: BrandProductDetailProduct;
  isMissingSizeChart: boolean;
  takesSizeChart: boolean;
  actions: BrandProductActions;
  publicPageLink?: ReactNode;
};

export const BrandProductDetail = ({
  ImageComponent,
  product,
  isMissingSizeChart,
  takesSizeChart,
  actions,
  publicPageLink,
}: BrandProductDetailProps) => {
  const {
    name,
    imageUrl,
    imageUrls,
    price,
    effectivePrice,
    activeDiscount,
    categories,
    audience,
    sizes,
    isStretchable,
    isThrift,
    thriftConditionNotes,
    description,
    material,
    countryOfOrigin,
    careInstructions,
    warrantyTerms,
    manufacturerName,
  } = product;
  const showsFitRanges = takesSizeChart || sizes.some(({ fitRange }) => fitRange !== null);
  const otherImageUrls = imageUrls.filter((otherImageUrl) => otherImageUrl !== imageUrl);
  const productFacts = [
    { label: "Made for", value: audience ? PRODUCT_AUDIENCE_LABEL[audience] : null },
    { label: "Categories", value: categories.join(", ") },
    { label: "Second-hand condition", value: isThrift ? thriftConditionNotes : null },
    { label: "Material", value: material },
    { label: "Made in", value: countryOfOrigin },
    { label: "Care", value: careInstructions },
    { label: "Warranty", value: warrantyTerms },
    { label: "Manufacturer", value: manufacturerName },
  ].filter(({ value }) => value);
  const { blockedReasons = {} } = actions;
  const actionButtons = [
    { label: "Edit", run: actions.onEdit, blockedReason: blockedReasons.onEdit },
    {
      label: "Manage stock",
      run: actions.onManageStock,
      blockedReason: blockedReasons.onManageStock,
    },
    {
      label: "Sale price",
      run: actions.onManageDiscount,
      blockedReason: blockedReasons.onManageDiscount,
    },
    {
      label: "Size chart",
      run: actions.onEditSizeChart,
      blockedReason: blockedReasons.onEditSizeChart,
    },
    { label: "Delete", run: actions.onDelete, blockedReason: blockedReasons.onDelete },
  ].filter(({ run }) => run);

  return (
    <div className="grid gap-8 lg:grid-cols-[2fr_3fr]">
      <div className="space-y-3">
        <BrandProductImage
          ImageComponent={ImageComponent}
          src={imageUrl}
          alt={name}
          sizes={MAIN_IMAGE_SIZES}
          className="aspect-square w-full rounded-2xl"
        />
        {otherImageUrls.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {otherImageUrls.map((otherImageUrl, imageIndex) => (
              <BrandProductImage
                key={otherImageUrl}
                ImageComponent={ImageComponent}
                src={otherImageUrl}
                alt={`${name}, photo ${imageIndex + 2}`}
                sizes={THUMBNAIL_SIZES}
                className="size-24 rounded-xl"
              />
            ))}
          </div>
        )}
      </div>

      <div className="min-w-0 space-y-6">
        <div>
          <h1 className="break-words font-display text-2xl font-bold text-foreground">{name}</h1>
          <p className="mb-3 mt-1 text-base">
            <BrandProductPrice price={price} effectivePrice={effectivePrice} />
          </p>
          <BrandProductBadges product={product} isMissingSizeChart={isMissingSizeChart} />
          {activeDiscount && (
            <p className="mt-3 text-sm text-muted-foreground">
              On sale: {describeDiscountSize(activeDiscount)},{" "}
              {activeDiscount.endsAt
                ? `until ${formatDate(activeDiscount.endsAt)}`
                : "until you remove it"}
            </p>
          )}
          {publicPageLink && <div className="mt-3">{publicPageLink}</div>}
        </div>

        {actionButtons.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {actionButtons.map(({ label, run, blockedReason }) => (
              <Button
                key={label}
                variant="outline"
                size="sm"
                disabledReason={blockedReason}
                onClick={run}
              >
                {label}
              </Button>
            ))}
          </div>
        )}

        <DetailSection title="Sizes and stock">
          <Table
            caption={`Sizes and stock for ${name}`}
            columns={showsFitRanges ? [...SIZE_COLUMNS, ...FIT_COLUMNS] : SIZE_COLUMNS}
            rows={sizes}
            rowKey={({ id }) => id}
            emptyState="No sizes yet."
          />
          <div className="mt-3">
            <StretchBadge isStretchable={isStretchable} />
          </div>
        </DetailSection>

        {description && (
          <DetailSection title="Description">
            <p className="whitespace-pre-line break-words">{description}</p>
          </DetailSection>
        )}

        {productFacts.length > 0 && (
          <DetailSection title="Details">
            <dl className="space-y-2">
              {productFacts.map(({ label, value }) => (
                <div key={label} className="flex flex-wrap gap-x-2">
                  <dt className="font-medium text-foreground">{label}</dt>
                  <dd className="min-w-0 break-words">{value}</dd>
                </div>
              ))}
            </dl>
          </DetailSection>
        )}
      </div>
    </div>
  );
};
