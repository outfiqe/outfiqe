import { formatDateTime } from "@outfiqe/utils";

import type { MuseApplicationDetail } from "../api/creatorsSchemas";
import { MuseApplicationSection } from "./MuseApplicationSection";

export const ConsentRecord = ({ consents }: { consents: MuseApplicationDetail["consents"] }) => {
  const {
    termsVersion,
    termsAcceptedAt,
    consentAccuracyAt,
    consentContentRightsAt,
    consentReviewProcessingAt,
    marketingOptIn,
    marketingOptInAt,
  } = consents;

  const consentRows: { label: string; value: string }[] = [
    { label: "Terms version", value: termsVersion },
    { label: "Accepted the terms", value: formatDateTime(termsAcceptedAt) },
    { label: "Confirmed the information is accurate", value: formatDateTime(consentAccuracyAt) },
    { label: "Confirmed they own the content", value: formatDateTime(consentContentRightsAt) },
    {
      label: "Agreed to review and processing",
      value: formatDateTime(consentReviewProcessingAt),
    },
    {
      label: "Marketing emails",
      value: marketingOptIn ? `Yes, ${formatDateTime(marketingOptInAt)}` : "No",
    },
  ];

  return (
    <MuseApplicationSection title="Consent record">
      <dl className="grid gap-1.5 text-sm sm:grid-cols-2">
        {consentRows.map(({ label, value }) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
    </MuseApplicationSection>
  );
};
