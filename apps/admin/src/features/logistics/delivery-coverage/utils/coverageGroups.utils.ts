import { COVERAGE_GAP_KINDS, type CoverageGap, type CoverageGapKind } from "../api/coverageSchemas";
import { NO_COVERAGE_GAPS } from "../constants/coverage.constants";

export type CoverageGapGroup = { kind: CoverageGapKind; gaps: CoverageGap[] };

export const groupGapsByKind = (gaps: CoverageGap[]): CoverageGapGroup[] =>
  COVERAGE_GAP_KINDS.map((kind) => ({
    kind,
    gaps: gaps.filter((gap) => gap.kind === kind),
  })).filter((group) => group.gaps.length > NO_COVERAGE_GAPS);
