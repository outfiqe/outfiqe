import type { PolicyDocumentType, PublicPolicyVersionSummary } from "@outfiqe/types";
import Link from "next/link";

import { formatNepalDate } from "@/shared/lib/nepalFormatting";

import { buildPolicyVersionPath } from "../constants/policyDocuments";

type PolicyVersionHistoryProps = {
  documentType: PolicyDocumentType;
  versions: PublicPolicyVersionSummary[] | null;
};

export const PolicyVersionHistory = ({ documentType, versions }: PolicyVersionHistoryProps) => (
  <section aria-labelledby="version-history" className="mt-12 border-t border-border pt-8">
    <h2 id="version-history" className="font-display text-xl font-bold text-foreground">
      Version history
    </h2>

    {versions === null && (
      <p className="mt-3 text-sm text-muted-foreground">
        Earlier versions couldn&apos;t be loaded. Refresh the page to try again.
      </p>
    )}
    {versions?.length === 0 && (
      <p className="mt-3 text-sm text-muted-foreground">There are no earlier versions.</p>
    )}

    {versions && versions.length > 0 && (
      <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
        {versions.map(({ id, versionNumber, effectiveAt, changeSummary }) => (
          <li key={id}>
            <Link
              href={buildPolicyVersionPath(documentType, versionNumber)}
              className="font-medium text-foreground underline underline-offset-2"
            >
              Version {versionNumber}
            </Link>
            {effectiveAt && <span> · effective {formatNepalDate(effectiveAt)}</span>}
            {changeSummary && <p className="mt-0.5">{changeSummary}</p>}
          </li>
        ))}
      </ul>
    )}
  </section>
);
