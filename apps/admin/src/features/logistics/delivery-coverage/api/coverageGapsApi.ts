import { apiClient } from "@/lib/apiClient";

import { COVERAGE_COUNTRY_CODE } from "../constants/coverage.constants";
import { type CoverageGap, coverageGapsResponseSchema } from "./coverageSchemas";

const COVERAGE_GAPS_PATH = "/logistics/admin/coverage-gaps";

export const coverageGapsApi = {
  async list(): Promise<CoverageGap[]> {
    const res = await apiClient.get(COVERAGE_GAPS_PATH, {
      params: { countryCode: COVERAGE_COUNTRY_CODE },
    });
    return coverageGapsResponseSchema.parse(res.data).gaps;
  },
};
