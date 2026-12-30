import { Button } from "@outfiqe/design-system";

const ONE_PRODUCT = 1;

const describeUnlabelledCount = (unlabelledCount: number): string =>
  unlabelledCount === ONE_PRODUCT
    ? "1 product doesn't say who it's for."
    : `${unlabelledCount.toLocaleString()} products don't say who they're for.`;

type UnlabelledProductsNoticeProps = {
  unlabelledCount: number;
  blockedReason?: string;
  onLabelProducts: () => void;
};

export const UnlabelledProductsNotice = ({
  unlabelledCount,
  blockedReason,
  onLabelProducts,
}: UnlabelledProductsNoticeProps) => (
  <div
    role="status"
    className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4"
  >
    <p className="min-w-0 flex-1 basis-64 text-sm text-foreground">
      {describeUnlabelledCount(unlabelledCount)} Label them so shoppers can find them under Women,
      Men or Unisex.
    </p>
    <Button variant="outline" size="sm" disabledReason={blockedReason} onClick={onLabelProducts}>
      Label products
    </Button>
  </div>
);
