"use client";

import { Button, CheriqIcon, Tooltip } from "@outfiqe/design-system";
import { type ProductAudience, THRIFT_CONDITION_LABEL, type ThriftCondition } from "@outfiqe/utils";
import { Shirt, Star } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { useAuth } from "@/features/auth/context/AuthContext";
import { useToggleWishlist, WORK_ACCOUNT_CANNOT_SAVE_PRODUCT_MESSAGE } from "@/features/wishlist";
import { AppImage } from "@/shared/components/AppImage";
import { type TrendingRank, TrendingRankBadge } from "@/shared/components/TrendingRankBadge";
import { cn } from "@/shared/lib/cn";
import type { ResponsiveImage } from "@/shared/lib/responsiveImage";

import { ProductAudienceBadge } from "./ProductAudienceBadge";

const PRODUCT_CARD_SIZES = "(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw";

export type ProductType = string;

export interface ExploreProduct {
  id: string;
  brand: string;
  name: string;
  price: number;
  effectivePrice?: number;
  discountPercent?: number | null;
  creatorBuyerCount: number;
  unitsSold: number;
  categorySlugs?: string[];
  type?: ProductType;
  lowStock?: boolean;
  isNew?: boolean;
  audience?: ProductAudience | null;
  isThrift?: boolean;
  thriftConditionRating?: ThriftCondition | null;
  image?: string;
  responsiveImage?: ResponsiveImage | null;
  isSaved?: boolean;
  avgRating?: number | null;
  reviewCount?: number;
}

const SWATCH_PALETTE = [
  "#e3d5c5",
  "#c9d3d8",
  "#d9c7a8",
  "#d4cbe0",
  "#cdd3c0",
  "#e0d0c8",
  "#c8d0d6",
  "#dccab5",
];

const AVATAR_COLORS = ["#c9a27a", "#7d8fa3", "#a3785a"];

const getSwatchColor = (productId: string) => {
  const charCodeSum = [...productId].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return SWATCH_PALETTE[charCodeSum % SWATCH_PALETTE.length];
};

type ProductCardProps = {
  product: ExploreProduct;
  onToggleSaved?: (productId: string, saved: boolean) => void;
  trendingRank?: TrendingRank;
};

export const ProductCard = ({ product, onToggleSaved, trendingRank }: ProductCardProps) => {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isWorkAccount } = useAuth();
  const wishlistMutation = useToggleWishlist();
  const {
    id,
    brand,
    name,
    price,
    effectivePrice,
    discountPercent,
    creatorBuyerCount,
    unitsSold,
    lowStock,
    isNew,
    audience,
    isThrift,
    thriftConditionRating,
    image,
    responsiveImage,
    isSaved,
    avgRating,
    reviewCount,
  } = product;
  const [saved, setSaved] = useState(isSaved ?? false);
  const [lastSeenIsSaved, setLastSeenIsSaved] = useState(isSaved ?? false);
  if ((isSaved ?? false) !== lastSeenIsSaved) {
    setLastSeenIsSaved(isSaved ?? false);
    setSaved(isSaved ?? false);
  }

  const avatarCount = Math.min(creatorBuyerCount, 3);
  const badgeLabel = isNew ? "New" : lowStock ? "Low stock" : null;

  const toggleSaved = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();

    if (!isAuthenticated) {
      router.push(`/login?redirect=${encodeURIComponent(pathname)}`);
      return;
    }

    const wasSaved = saved;
    const next = !wasSaved;
    setSaved(next);
    wishlistMutation.mutate(
      { productId: id, saved: wasSaved },
      { onError: () => setSaved(wasSaved) },
    );
    onToggleSaved?.(id, next);
  };

  return (
    <Link href={`/product/${id}`} prefetch={false} className="group block">
      <div
        className="relative flex aspect-4/5 items-center justify-center overflow-hidden rounded-2xl bg-muted"
        style={image ? undefined : { backgroundColor: getSwatchColor(id) }}
      >
        {image && (
          <AppImage
            src={image}
            image={responsiveImage}
            alt={name}
            fill
            sizes={PRODUCT_CARD_SIZES}
          />
        )}

        {trendingRank ? (
          <TrendingRankBadge rank={trendingRank} />
        ) : (
          badgeLabel && (
            <span className="absolute left-3 top-3 rounded bg-primary px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-primary-foreground">
              {badgeLabel}
            </span>
          )
        )}

        {isWorkAccount ? (
          <Tooltip content={WORK_ACCOUNT_CANNOT_SAVE_PRODUCT_MESSAGE}>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Stash it"
              disabled
              className="absolute right-3 top-3 size-8 bg-background/90 text-foreground hover:bg-background"
            >
              <CheriqIcon className="size-4" />
            </Button>
          </Tooltip>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            aria-label={saved ? "Remove from stash" : "Stash it"}
            aria-pressed={saved}
            onClick={toggleSaved}
            disabled={wishlistMutation.isPending}
            className={cn(
              "absolute right-3 top-3 size-8 bg-background/90 text-foreground hover:bg-background",
              saved && "text-primary",
            )}
          >
            <CheriqIcon className="size-4" isCheriqed={saved} />
          </Button>
        )}

        {!image && <Shirt className="size-16 text-foreground/25" strokeWidth={1} />}

        {(isThrift || audience) && (
          <div className="absolute inset-x-2.5 bottom-2.5 flex flex-wrap gap-1">
            {isThrift && (
              <span className="rounded-full bg-thrift px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-thrift-foreground">
                Thrift
                {thriftConditionRating && ` · ${THRIFT_CONDITION_LABEL[thriftConditionRating]}`}
              </span>
            )}
            {audience && <ProductAudienceBadge audience={audience} />}
          </div>
        )}
      </div>

      <p className="mt-3 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
        {brand}
      </p>
      <div className="mt-0.5 flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-sm text-foreground">{name}</p>
        {Boolean(reviewCount) && typeof avgRating === "number" && (
          <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
            <Star className="size-3 fill-primary text-primary" />
            {avgRating.toFixed(1)}
          </span>
        )}
      </div>
      {discountPercent ? (
        <div className="mt-1 flex items-center gap-1.5">
          <p className="text-sm font-bold text-foreground">
            Rs. {(effectivePrice ?? price).toLocaleString()}
          </p>
          <p className="text-xs text-muted-foreground line-through">Rs. {price.toLocaleString()}</p>
          <span className="rounded bg-destructive/10 px-1 py-0.5 text-[10px] font-bold text-destructive">
            {discountPercent}% OFF
          </span>
        </div>
      ) : (
        <p className="mt-1 text-sm font-bold text-foreground">Rs. {price.toLocaleString()}</p>
      )}

      {(creatorBuyerCount > 0 || unitsSold > 0) && (
        <div className="mt-1.5 flex items-center gap-1.5">
          {creatorBuyerCount > 0 && (
            <div className="flex -space-x-1.5">
              {Array.from({ length: avatarCount }).map((_, i) => (
                <span
                  key={i}
                  className="size-4 rounded-full border border-background"
                  style={{ backgroundColor: AVATAR_COLORS[i % AVATAR_COLORS.length] }}
                />
              ))}
            </div>
          )}
          <span className="text-xs text-muted-foreground">
            {creatorBuyerCount > 0 &&
              `Worn by ${creatorBuyerCount} ${creatorBuyerCount === 1 ? "muse" : "muses"}`}
            {creatorBuyerCount > 0 && unitsSold > 0 && <span aria-hidden> · </span>}
            {unitsSold > 0 && `${unitsSold.toLocaleString()} bought`}
          </span>
        </div>
      )}
    </Link>
  );
};
