import type { ReactNode } from "react";

import { RecordRow } from "../record-list/RecordRow";
import type { BrandPlatformComponents } from "./brandDashboard.types";
import { BrandProductImage } from "./BrandProductImage";

const ROW_IMAGE_SIZES = "56px";

type BrandListRowProps = BrandPlatformComponents & {
  imageUrl: string | null;
  title: ReactNode;
  details: ReactNode;
  trailing?: ReactNode;
  actions?: ReactNode;
  href?: string;
};

export const BrandListRow = ({ ImageComponent, imageUrl, ...rowContent }: BrandListRowProps) => (
  <RecordRow
    {...rowContent}
    media={
      <BrandProductImage
        ImageComponent={ImageComponent}
        src={imageUrl}
        sizes={ROW_IMAGE_SIZES}
        className="aspect-3/4 w-14 rounded-lg"
      />
    }
  />
);
