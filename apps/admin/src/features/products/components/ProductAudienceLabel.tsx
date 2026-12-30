import { FilterChip } from "@outfiqe/design-system";
import {
  PRODUCT_AUDIENCE_LABEL,
  PRODUCT_AUDIENCE_VALUES,
  type ProductAudience,
} from "@outfiqe/utils";

type ProductAudienceLabelProps = {
  audience: ProductAudience | null;
  canChange: boolean;
  isSaving: boolean;
  onChange: (audience: ProductAudience) => void;
};

export const ProductAudienceLabel = ({
  audience,
  canChange,
  isSaving,
  onChange,
}: ProductAudienceLabelProps) => {
  if (!canChange) {
    return (
      <p className="mt-3 text-sm text-muted-foreground">
        Made for: {audience ? PRODUCT_AUDIENCE_LABEL[audience] : "Not set"}
      </p>
    );
  }

  return (
    <fieldset className="mt-4" disabled={isSaving}>
      <legend className="text-sm font-medium text-foreground">Who is it for?</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {PRODUCT_AUDIENCE_VALUES.map((audienceOption) => (
          <FilterChip
            key={audienceOption}
            isSelected={audienceOption === audience}
            onClick={() => {
              if (audienceOption !== audience) onChange(audienceOption);
            }}
          >
            {PRODUCT_AUDIENCE_LABEL[audienceOption]}
          </FilterChip>
        ))}
      </div>
    </fieldset>
  );
};
