import type { BusinessDetailRow } from "../utils/groupBusinessDetails";

export const BusinessDetailList = ({ rows }: { rows: BusinessDetailRow[] }) => (
  <dl className="space-y-1 text-sm">
    {rows.map(({ field, label, value }) => (
      <div key={field} className="flex flex-wrap gap-x-1.5">
        <dt className="text-muted-foreground">{label}:</dt>
        <dd className="break-words whitespace-pre-line text-foreground">{value}</dd>
      </div>
    ))}
  </dl>
);
