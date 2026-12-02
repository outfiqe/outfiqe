import { Button, FormBanner, Skeleton } from "@outfiqe/design-system";
import { Link } from "@tanstack/react-router";

import type { CoverageGap, CoverageGapKind } from "../api/coverageSchemas";
import {
  COVERAGE_GAP_KIND_COPY,
  COVERAGE_GAPS_EMPTY_HINT,
  COVERAGE_GAPS_EMPTY_MESSAGE,
  COVERAGE_GAPS_ERROR_MESSAGE,
  COVERAGE_GAPS_LOADING_ROW_COUNT,
  NO_COVERAGE_GAPS,
} from "../constants/coverage.constants";
import { useCoverageGaps } from "../hooks/useCoverageGaps";
import { groupGapsByKind } from "../utils/coverageGroups.utils";
import { CoverageGapList } from "./CoverageGapList";

type GapGroupProps = { kind: CoverageGapKind; gaps: CoverageGap[] };

const GapGroup = ({ kind, gaps }: GapGroupProps) => {
  const { title, explanation, fixLinks } = COVERAGE_GAP_KIND_COPY[kind];
  const headingId = `coverage-gap-${kind}`;
  return (
    <section
      aria-labelledby={headingId}
      className="space-y-3 rounded-xl border border-border bg-card p-4"
    >
      <div>
        <h2 id={headingId} className="text-lg font-semibold text-foreground">
          {title} ({gaps.length})
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{explanation}</p>
      </div>
      <CoverageGapList gaps={gaps} label={title} />
      <div className="flex flex-wrap gap-2">
        {fixLinks.map(({ label, to }) => (
          <Button key={label} asChild variant="outline" size="sm">
            <Link to={to}>{label}</Link>
          </Button>
        ))}
      </div>
    </section>
  );
};

export const CoverageGapsPage = () => {
  const { data: gaps, isPending, isError, refetch } = useCoverageGaps();
  const gapGroups = gaps ? groupGapsByKind(gaps) : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Coverage gaps</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Places where delivery, cash collection or brand pickup doesn&apos;t line up with what
          shoppers and brands are promised.
        </p>
      </div>

      {isPending && (
        <div className="space-y-3" aria-busy="true" aria-label="Loading coverage gaps">
          {Array.from({ length: COVERAGE_GAPS_LOADING_ROW_COUNT }, (_unused, rowIndex) => (
            <Skeleton key={rowIndex} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      )}

      {isError && (
        <FormBanner className="flex items-center justify-between gap-3">
          <span>{COVERAGE_GAPS_ERROR_MESSAGE}</span>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Retry
          </Button>
        </FormBanner>
      )}

      {gaps && gapGroups.length === NO_COVERAGE_GAPS && (
        <div className="rounded-xl border border-border bg-card p-6 text-center">
          <p className="font-medium text-foreground">{COVERAGE_GAPS_EMPTY_MESSAGE}</p>
          <p className="mt-1 text-sm text-muted-foreground">{COVERAGE_GAPS_EMPTY_HINT}</p>
        </div>
      )}

      {gapGroups.map(({ kind, gaps: groupedGaps }) => (
        <GapGroup key={kind} kind={kind} gaps={groupedGaps} />
      ))}
    </div>
  );
};
