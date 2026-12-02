import { useQuery } from "@tanstack/react-query";

import { coverageGapsApi } from "../api/coverageGapsApi";
import { COVERAGE_GAPS_QUERY_KEY } from "../constants/coverage.constants";

export const useCoverageGaps = () =>
  useQuery({ queryKey: COVERAGE_GAPS_QUERY_KEY, queryFn: coverageGapsApi.list });
