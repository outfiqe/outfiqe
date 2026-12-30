import Link from "next/link";

import { AppImage } from "@/shared/components/AppImage";
import { cn } from "@/shared/lib/cn";
import { formatRupees } from "@/shared/lib/formatRupees";

import type { HeroProduct } from "../api/heroSlideSchemas";

const CARD_PHOTO_SIZES = "180px";
const CARD_TILT_CLASSES = ["-rotate-6", "ml-2 rotate-6"];

type HeroProductCardsProps = {
  products: HeroProduct[];
};

export const HeroProductCards = ({ products }: HeroProductCardsProps) => (
  <ul className="hidden shrink-0 items-center md:flex">
    {products.map(
      ({ id, name, imageUrl, image, price, effectivePrice, discountPercent }, index) => (
        <li key={id} className={cn("w-[calc(var(--hero-height)*0.27)]", CARD_TILT_CLASSES[index])}>
          <Link
            href={`/product/${id}`}
            prefetch={false}
            className="block rounded-2xl bg-card p-2 text-card-foreground shadow-xl transition-transform hover:-translate-y-1 motion-reduce:transition-none"
          >
            <span className="relative block aspect-square overflow-hidden rounded-xl bg-muted">
              {imageUrl && (
                <AppImage src={imageUrl} image={image} alt="" fill sizes={CARD_PHOTO_SIZES} />
              )}
            </span>
            <span className="mt-1.5 block truncate text-xs font-semibold">{name}</span>
            <span className="flex flex-wrap items-baseline gap-x-1.5 text-xs">
              <span className="font-bold">{formatRupees(effectivePrice)}</span>
              {discountPercent !== null && (
                <s className="text-muted-foreground">{formatRupees(price)}</s>
              )}
            </span>
          </Link>
        </li>
      ),
    )}
  </ul>
);
