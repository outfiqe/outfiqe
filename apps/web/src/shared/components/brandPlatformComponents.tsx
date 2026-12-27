"use client";

import type { BrandImageProps, BrandPlatformComponents } from "@outfiqe/components";
import Link from "next/link";

import { AppImage } from "./AppImage";

const BrandImage = ({ src, alt, sizes }: BrandImageProps) => (
  <AppImage src={src} alt={alt} sizes={sizes} fill />
);

export const brandPlatformComponents: BrandPlatformComponents = {
  LinkComponent: Link,
  ImageComponent: BrandImage,
};
