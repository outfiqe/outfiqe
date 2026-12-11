import type { PublicPolicyVersion } from "@outfiqe/types";

import { LegalDocument } from "@/features/marketing";
import { formatNepalDate } from "@/shared/lib/nepalFormatting";

import { PolicyMarkup } from "./PolicyMarkup";

export const PublishedPolicyDocument = ({ version }: { version: PublicPolicyVersion }) => {
  const { title, versionNumber, effectiveAt, body } = version;
  const effectiveLabel = effectiveAt ? ` · Effective ${formatNepalDate(effectiveAt)}` : "";

  return (
    <LegalDocument
      title={title}
      metaLine={`Version ${versionNumber}${effectiveLabel}`}
      status="published"
    >
      <PolicyMarkup body={body} />
    </LegalDocument>
  );
};
