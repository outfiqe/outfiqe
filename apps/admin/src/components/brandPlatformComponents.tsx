import type { BrandImageProps, BrandLinkProps, BrandPlatformComponents } from "@outfiqe/components";
import { Link } from "@tanstack/react-router";

const ABSOLUTE_HTTP_URL_PATTERN = /^https?:\/\//;

const BrandLink = ({ href, children, ...anchorProps }: BrandLinkProps) =>
  ABSOLUTE_HTTP_URL_PATTERN.test(href) ? (
    <a href={href} target="_blank" rel="noreferrer" {...anchorProps}>
      {children}
    </a>
  ) : (
    <Link to={href} {...anchorProps}>
      {children}
    </Link>
  );

const BrandImage = ({ src, alt, sizes }: BrandImageProps) => (
  <img
    src={src}
    alt={alt}
    sizes={sizes}
    loading="lazy"
    className="absolute inset-0 size-full object-cover"
  />
);

export const brandPlatformComponents: BrandPlatformComponents = {
  LinkComponent: BrandLink,
  ImageComponent: BrandImage,
};
