import { formatDate, formatDateTime } from "@outfiqe/utils";

import type { MuseApplicationDetail } from "../api/creatorsSchemas";
import { MuseApplicationSection } from "./MuseApplicationSection";

export const DecisionPanel = ({ detail }: { detail: MuseApplicationDetail }) => {
  const { decidedAt, decidedBy, decisionReason, moreInfoRequest, reapplyAllowedAt } = detail;

  return (
    <MuseApplicationSection title="Decision">
      <dl className="space-y-2 text-sm">
        {decidedAt && (
          <div>
            <dt className="text-xs text-muted-foreground">Decided</dt>
            <dd className="text-foreground">
              {formatDateTime(decidedAt)}
              {decidedBy ? ` by ${decidedBy.name}` : ""}
            </dd>
          </div>
        )}
        {decisionReason && (
          <div>
            <dt className="text-xs text-muted-foreground">Reason shown to the applicant</dt>
            <dd className="whitespace-pre-wrap text-foreground">{decisionReason}</dd>
          </div>
        )}
        {moreInfoRequest && (
          <div>
            <dt className="text-xs text-muted-foreground">More information requested</dt>
            <dd className="whitespace-pre-wrap text-foreground">{moreInfoRequest}</dd>
          </div>
        )}
        {reapplyAllowedAt && (
          <div>
            <dt className="text-xs text-muted-foreground">Can apply again from</dt>
            <dd className="text-foreground">{formatDate(reapplyAllowedAt)}</dd>
          </div>
        )}
      </dl>
    </MuseApplicationSection>
  );
};
