import type { PolicyDocumentType } from "@outfiqe/types";
import Link from "next/link";
import { Fragment } from "react";

import { buildPolicyPath } from "../constants/policyDocuments";

type LinkedDocument = { documentType: PolicyDocumentType; title: string };

export const PolicyLink = ({ documentType, title }: LinkedDocument) => (
  <Link
    href={buildPolicyPath(documentType)}
    target="_blank"
    rel="noopener noreferrer"
    className="font-medium text-foreground underline underline-offset-2"
  >
    {title}
    <span className="sr-only"> (opens in a new tab)</span>
  </Link>
);

export const PolicyLinks = ({ documents }: { documents: LinkedDocument[] }) => (
  <>
    {documents.map(({ documentType, title }, position) => (
      <Fragment key={documentType}>
        {position > 0 && (position === documents.length - 1 ? " and " : ", ")}
        <PolicyLink documentType={documentType} title={title} />
      </Fragment>
    ))}
  </>
);
