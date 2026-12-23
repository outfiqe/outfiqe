import { Button, FormBanner, Modal } from "@outfiqe/design-system";
import {
  findFitRangeDraftProblem,
  type FitRangeDraft,
  toFitRange,
  toFitRangeDraft,
} from "@outfiqe/utils";
import { useState } from "react";

import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";

import type { BrandProduct } from "../api/brandProductsSchemas";
import { useUpdateSizeChart } from "../hooks/useProductMutations";
import { listSizeChartWarnings } from "../utils/productSizes.utils";
import { FabricStretchField } from "./FabricStretchField";
import { FitRangeInputs } from "./FitRangeInputs";
import { SizeChartWarnings } from "./SizeChartWarnings";

type SizeChartModalProps = {
  product: BrandProduct;
  onClose: () => void;
};

export const SizeChartModal = ({ product, onClose }: SizeChartModalProps) => {
  const { id: productId, name, sizes } = product;
  const updateSizeChart = useUpdateSizeChart(productId);
  const [fitRangeDraftBySizeId, setFitRangeDraftBySizeId] = useState(
    () => new Map(sizes.map(({ id, fitRange }) => [id, toFitRangeDraft(fitRange)])),
  );
  const [isStretchable, setIsStretchable] = useState(product.isStretchable);
  const draftedSizes = sizes.map(({ id, label }) => ({
    sizeId: id,
    label,
    fitRange: fitRangeDraftBySizeId.get(id) ?? toFitRangeDraft(null),
  }));
  const hasRangeProblem = draftedSizes.some(
    ({ fitRange }) => findFitRangeDraftProblem(fitRange) !== null,
  );

  const changeFitRange = (sizeId: string, fitRange: FitRangeDraft) =>
    setFitRangeDraftBySizeId((current) => new Map(current).set(sizeId, fitRange));

  const saveSizeChart = () =>
    updateSizeChart.mutate(
      {
        isStretchable,
        sizes: draftedSizes.map(({ sizeId, fitRange }) => ({
          sizeId,
          fitRange: toFitRange(fitRange),
        })),
      },
      { onSuccess: onClose },
    );

  return (
    <Modal
      open
      onClose={onClose}
      title={`Size chart for ${name}`}
      description="The height and weight each size is cut for. Shoppers see this on the product page, and you can change it at any time, even after sales."
      className="sm:max-w-2xl"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={saveSizeChart}
            disabled={hasRangeProblem}
            isLoading={updateSizeChart.isPending}
          >
            Save size chart
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {updateSizeChart.isError && (
          <FormBanner>{getBrandActionErrorMessage(updateSizeChart.error)}</FormBanner>
        )}
        {draftedSizes.map(({ sizeId, label, fitRange }) => (
          <fieldset key={sizeId} className="rounded-lg border border-border p-3">
            <legend className="px-1 text-sm font-semibold text-foreground">{label}</legend>
            <FitRangeInputs
              sizeLabel={label}
              value={fitRange}
              problem={findFitRangeDraftProblem(fitRange)}
              onChange={(nextFitRange) => changeFitRange(sizeId, nextFitRange)}
            />
          </fieldset>
        ))}
        <SizeChartWarnings warnings={listSizeChartWarnings(draftedSizes)} />
        <FabricStretchField value={isStretchable} onChange={setIsStretchable} />
      </div>
    </Modal>
  );
};
