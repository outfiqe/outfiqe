import { RadioGroup } from "@outfiqe/design-system";
import {
  PRODUCT_AUDIENCE_LABEL,
  PRODUCT_AUDIENCE_VALUES,
  type ProductAudience,
} from "@outfiqe/utils";

const AUDIENCE_DESCRIPTION: Record<ProductAudience, string> = {
  WOMEN: "Cut and sized for women.",
  MEN: "Cut and sized for men.",
  UNISEX: "Made to fit everyone, not just worn by anyone.",
};

const AUDIENCE_OPTIONS = PRODUCT_AUDIENCE_VALUES.map((audience) => ({
  value: audience,
  label: PRODUCT_AUDIENCE_LABEL[audience],
  description: AUDIENCE_DESCRIPTION[audience],
}));

type ProductAudienceFieldProps = {
  value: ProductAudience | null;
  onChange: (audience: ProductAudience) => void;
  errorMessage?: string;
  disabled?: boolean;
};

export const ProductAudienceField = ({
  value,
  onChange,
  errorMessage,
  disabled,
}: ProductAudienceFieldProps) => (
  <div>
    <RadioGroup
      legend="Who is it for?"
      isLegendVisible
      options={AUDIENCE_OPTIONS}
      value={value}
      onChange={onChange}
      disabled={disabled}
      className="sm:grid sm:grid-cols-3 sm:gap-2 sm:space-y-0"
    />
    {errorMessage && (
      <p role="alert" className="mt-1.5 text-xs text-destructive">
        {errorMessage}
      </p>
    )}
  </div>
);
