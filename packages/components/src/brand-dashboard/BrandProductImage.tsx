import { cn } from "@outfiqe/design-system";
import { Shirt } from "lucide-react";

import type { BrandPlatformComponents } from "./brandDashboard.types";

type BrandProductImageProps = Pick<BrandPlatformComponents, "ImageComponent"> & {
  src: string | null;
  sizes: string;
  alt?: string;
  className?: string;
};

export const BrandProductImage = ({
  ImageComponent,
  src,
  sizes,
  alt = "",
  className,
}: BrandProductImageProps) => (
  <span
    className={cn(
      "relative flex shrink-0 items-center justify-center overflow-hidden bg-muted",
      className,
    )}
  >
    {src ? (
      <ImageComponent src={src} alt={alt} sizes={sizes} />
    ) : (
      <Shirt className="size-6 text-foreground/25" strokeWidth={1} aria-hidden />
    )}
  </span>
);
