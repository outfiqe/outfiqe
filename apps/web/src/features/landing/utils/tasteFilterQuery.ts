import { type ProductAudience, toProductAudienceParam } from "@outfiqe/utils";

import { ALL_AUDIENCES } from "@/shared/components/AudienceFilter";
import { ALL_TYPE_ID } from "@/shared/components/CategoryTypeFilters";

type TasteFilters = {
  categorySlug: string;
  typeId?: string;
  audience?: ProductAudience | typeof ALL_AUDIENCES;
};

export const toTasteFilterQuery = ({
  categorySlug,
  typeId = ALL_TYPE_ID,
  audience = ALL_AUDIENCES,
}: TasteFilters): string => {
  const params = new URLSearchParams({ category: categorySlug });
  if (typeId !== ALL_TYPE_ID) params.set("type", typeId);
  if (audience !== ALL_AUDIENCES) params.set("audience", toProductAudienceParam(audience));
  return params.toString();
};
