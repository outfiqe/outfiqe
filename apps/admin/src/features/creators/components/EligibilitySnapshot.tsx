import { Badge } from "@outfiqe/design-system";
import { formatDate, formatDateTime } from "@outfiqe/utils";

import type { MuseApplicationDetail } from "../api/creatorsSchemas";
import { toEligibilityCriterionRows } from "../utils/eligibilitySnapshot.utils";
import { MuseApplicationSection } from "./MuseApplicationSection";

const NO_SNAPSHOT_MESSAGE = "No eligibility snapshot (submitted before eligibility checks).";

const SignalRow = ({ label, value }: { label: string; value: string | number }) => (
  <div className="flex gap-2">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="text-foreground">{value}</dd>
  </div>
);

export const EligibilitySnapshot = ({
  snapshot,
}: {
  snapshot: MuseApplicationDetail["eligibilitySnapshot"];
}) => {
  if (!snapshot) {
    return (
      <MuseApplicationSection title="Eligibility at submission">
        <p className="text-sm text-muted-foreground">{NO_SNAPSHOT_MESSAGE}</p>
      </MuseApplicationSection>
    );
  }

  const { capturedAt, eligibility, signals } = snapshot;
  const criterionRows = toEligibilityCriterionRows(eligibility.criteria);
  const { invite } = signals;

  return (
    <MuseApplicationSection
      title="Eligibility at submission"
      description={`Captured ${formatDateTime(capturedAt)}`}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th scope="col" className="py-1 pr-3 font-medium">
                Criterion
              </th>
              <th scope="col" className="py-1 pr-3 font-medium">
                At submission
              </th>
              <th scope="col" className="py-1 pr-3 font-medium">
                Required
              </th>
              <th scope="col" className="py-1 font-medium">
                Result
              </th>
            </tr>
          </thead>
          <tbody>
            {criterionRows.map(({ id, label, current, required, met }) => (
              <tr key={id} className="border-t border-border">
                <th scope="row" className="py-2 pr-3 font-medium text-foreground">
                  {label}
                </th>
                <td className="py-2 pr-3 text-foreground">{current}</td>
                <td className="py-2 pr-3 text-muted-foreground">{required}</td>
                <td className="py-2">
                  <Badge tone={met ? "success" : "negative"} showDot={false}>
                    {met ? "Met" : "Not met"}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="grid gap-1 border-t border-border pt-3 text-sm sm:grid-cols-2">
        <SignalRow label="Looks posted" value={signals.totalLooks} />
        <SignalRow label="Held for review" value={signals.looksHeldForReview} />
        <SignalRow label="Suppressed" value={signals.looksSuppressed} />
        <SignalRow label="Open reports" value={signals.openReports} />
        <SignalRow label="Upheld reports" value={signals.upheldReports} />
        <SignalRow label="Duplicate-photo reports" value={signals.duplicateImageReports} />
        <SignalRow label="Account created" value={formatDate(signals.accountCreatedAt)} />
        <SignalRow
          label="Invited by"
          value={
            invite
              ? `${invite.invitedBy?.name ?? "Unknown staff"} on ${formatDate(invite.invitedAt)}`
              : "Not invited"
          }
        />
      </dl>
      {invite?.note && <p className="text-sm text-muted-foreground">Invite note: {invite.note}</p>}
    </MuseApplicationSection>
  );
};
