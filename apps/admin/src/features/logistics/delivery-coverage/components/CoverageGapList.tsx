import type { CoverageGap } from "../api/coverageSchemas";

type CoverageGapListProps = { gaps: CoverageGap[]; label: string };

export const CoverageGapList = ({ gaps, label }: CoverageGapListProps) => (
  <ul className="space-y-1 text-sm" aria-label={label}>
    {gaps.map(({ kind, locationId, hubId, brandId, label: gapLabel, detail }) => (
      <li key={`${kind}-${locationId ?? hubId ?? brandId}-${gapLabel}`}>
        <span className="font-medium text-foreground">{gapLabel}</span>
        <span className="text-muted-foreground"> — {detail}</span>
      </li>
    ))}
  </ul>
);
