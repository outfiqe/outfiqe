import { cn } from "@outfiqe/design-system";

import {
  RECORD_CARD_CLASS_NAME,
  RECORD_FOCUS_CLASS_NAME,
} from "../record-list/recordList.constants";
import type { BrandPlatformComponents, BrandProductCardProduct } from "./brandDashboard.types";
import { type BrandProductActions, BrandProductActionsMenu } from "./BrandProductActionsMenu";
import { BrandProductBadges } from "./BrandProductBadges";
import { BrandProductImage } from "./BrandProductImage";
import { BrandProductPrice } from "./BrandProductPrice";

const CARD_IMAGE_SIZES = "(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw";

type BrandProductCardProps = BrandPlatformComponents & {
  product: BrandProductCardProduct;
  href: string;
  isMissingSizeChart: boolean;
  actions: BrandProductActions;
};

export const BrandProductCard = ({
  LinkComponent,
  ImageComponent,
  product,
  href,
  isMissingSizeChart,
  actions,
}: BrandProductCardProps) => {
  const { name, imageUrl, price, effectivePrice } = product;

  return (
    <div
      className={cn(
        RECORD_CARD_CLASS_NAME,
        "relative overflow-hidden transition-colors hover:border-foreground/30",
      )}
    >
      <LinkComponent
        href={href}
        className={cn("block h-full cursor-pointer rounded-2xl", RECORD_FOCUS_CLASS_NAME)}
      >
        <BrandProductImage
          ImageComponent={ImageComponent}
          src={imageUrl}
          sizes={CARD_IMAGE_SIZES}
          className="aspect-square w-full"
        />
        <span className="block p-3">
          <span className="block truncate text-sm font-semibold text-foreground">{name}</span>
          <span className="mb-2 mt-0.5 block text-xs">
            <BrandProductPrice price={price} effectivePrice={effectivePrice} />
          </span>
          <BrandProductBadges product={product} isMissingSizeChart={isMissingSizeChart} />
        </span>
      </LinkComponent>
      <BrandProductActionsMenu {...actions} productName={name} className="absolute right-2 top-2" />
    </div>
  );
};
