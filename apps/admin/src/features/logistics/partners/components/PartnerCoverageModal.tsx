import { Button, FormBanner, Modal } from "@outfiqe/design-system";
import { useState } from "react";

import { getErrorMessage } from "@/lib/errorMessages";

import type { CoverageGap } from "../../delivery-coverage/api/coverageSchemas";
import { CoverageGapList } from "../../delivery-coverage/components/CoverageGapList";
import { CoverageRulesEditor } from "../../delivery-coverage/components/CoverageRulesEditor";
import { NO_COVERAGE_GAPS } from "../../delivery-coverage/constants/coverage.constants";
import {
  toPartnerRuleBodies,
  toPartnerRuleDrafts,
} from "../../delivery-coverage/utils/coverageRules.utils";
import type { DeliveryPartner, PartnerCoverageBody } from "../api/partnersSchemas";
import { useCheckPartnerCoverage } from "../hooks/useCheckPartnerCoverage";
import { useReplacePartnerCoverage } from "../hooks/useReplacePartnerCoverage";

const SINGLE_GAP = 1;

const describeGapCount = (gapCount: number): string =>
  gapCount === SINGLE_GAP ? "1 coverage gap" : `${gapCount} coverage gaps`;

type PartnerCoverageModalProps = {
  partner: DeliveryPartner;
  hubId: string;
  hubName: string;
  onClose: () => void;
};

export const PartnerCoverageModal = ({
  partner,
  hubId,
  hubName,
  onClose,
}: PartnerCoverageModalProps) => {
  const [rules, setRules] = useState(() => toPartnerRuleDrafts(partner.coverage, hubId));
  const [warnedGaps, setWarnedGaps] = useState<CoverageGap[] | null>(null);

  const saveCoverage = useReplacePartnerCoverage(partner.id, onClose);
  const checkCoverage = useCheckPartnerCoverage(partner.id, (gaps, body) => {
    if (gaps.length > NO_COVERAGE_GAPS) setWarnedGaps(gaps);
    else saveCoverage.mutate(body);
  });

  const coverageBody: PartnerCoverageBody = { hubId, rules: toPartnerRuleBodies(rules) };
  const isBusy = checkCoverage.isPending || saveCoverage.isPending;
  const failure = checkCoverage.error ?? saveCoverage.error;
  const title = `Where ${partner.name} delivers from ${hubName}`;

  return (
    <Modal open onClose={onClose} title={title} ariaLabel={title}>
      {failure && <FormBanner className="mb-3">{getErrorMessage(failure)}</FormBanner>}

      {warnedGaps ? (
        <div className="space-y-3">
          <FormBanner>Saving this leaves {describeGapCount(warnedGaps.length)}:</FormBanner>
          <CoverageGapList gaps={warnedGaps} label="Coverage gaps this change leaves" />
          <div className="flex justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setWarnedGaps(null)}
              disabled={isBusy}
            >
              Go back
            </Button>
            <Button
              type="button"
              onClick={() => saveCoverage.mutate(coverageBody)}
              isLoading={saveCoverage.isPending}
            >
              Save anyway
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className="mb-4 text-sm text-muted-foreground">
            Choose the places this courier delivers to from this hub, and switch off any place
            inside them it doesn&apos;t reach. Lower priority numbers are tried first.
          </p>
          <CoverageRulesEditor rules={rules} onChange={setRules} hasPriority />
          <div className="flex justify-end gap-2.5 pt-5">
            <Button type="button" variant="outline" onClick={onClose} disabled={isBusy}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => checkCoverage.mutate(coverageBody)}
              isLoading={isBusy}
            >
              Save coverage
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
};
