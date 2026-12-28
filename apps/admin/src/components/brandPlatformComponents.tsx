import type { BrandImageProps, BrandLinkProps, BrandPlatformComponents } from "@outfiqe/components";
import { Link, useRouterState } from "@tanstack/react-router";

const ABSOLUTE_HTTP_URL_PATTERN = /^https?:\/\//;

const InAppLink = ({ href, children, ...anchorProps }: BrandLinkProps) => {
  const openedFromPath = useRouterState({ select: ({ location }) => location.pathname });

  return (
    <Link to={href} state={{ openedFromPath }} {...anchorProps}>
      {children}
    </Link>
  );
};

const BrandLink = ({ href, children, ...anchorProps }: BrandLinkProps) =>
  ABSOLUTE_HTTP_URL_PATTERN.test(href) ? (
    <a href={href} target="_blank" rel="noreferrer" {...anchorProps}>
      {children}
    </a>
  ) : (
    <InAppLink href={href} {...anchorProps}>
      {children}
    </InAppLink>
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
