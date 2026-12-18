export type ResponsiveImageFormat = "avif" | "webp" | "jpeg";

export type ResponsiveImageSource = {
  format: ResponsiveImageFormat;
  srcSet: string;
};

export type ResponsiveImage = {
  url: string;
  lqip: string | null;
  width: number | null;
  height: number | null;
  sources: ResponsiveImageSource[];
};
