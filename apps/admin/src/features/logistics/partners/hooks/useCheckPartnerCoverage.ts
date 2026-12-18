import { useApiMutation } from "@outfiqe/hooks";

import type { ApiClientError } from "@/lib/apiClient";

import type { CoverageGap } from "../../delivery-coverage/api/coverageSchemas";
import { partnersApi } from "../api/partnersApi";
import type { PartnerCoverageBody } from "../api/partnersSchemas";

export const useCheckPartnerCoverage = (
  partnerId: string,
  onChecked: (gaps: CoverageGap[], body: PartnerCoverageBody) => void,
) =>
  useApiMutation<CoverageGap[], ApiClientError, PartnerCoverageBody>({
    mutationFn: (body) => partnersApi.checkCoverage(partnerId, body),
    onSuccess: (gaps, body) => onChecked(gaps, body),
  });
