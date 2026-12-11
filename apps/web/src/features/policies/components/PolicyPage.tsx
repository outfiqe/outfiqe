import type { PolicyDocumentType } from "@outfiqe/types";
import type { ReactNode } from "react";

import { MarketingShell } from "@/features/marketing";
import type { Breadcrumb } from "@/shared/seo";

import { getCurrentPolicyServer, getPolicyHistoryServer } from "../api/policiesServer";
import { PolicyVersionHistory } from "./PolicyVersionHistory";
import { PublishedPolicyDocument } from "./PublishedPolicyDocument";

type PolicyPageProps = {
  documentType: PolicyDocumentType;
  breadcrumbs: Breadcrumb[];
  children: ReactNode;
};

export const PolicyPage = async ({ documentType, breadcrumbs, children }: PolicyPageProps) => {
  const publishedVersion = await getCurrentPolicyServer(documentType);
  const history = publishedVersion ? await getPolicyHistoryServer(documentType) : null;

  return (
    <MarketingShell width="prose" breadcrumbs={breadcrumbs}>
      {publishedVersion ? (
        <>
          <PublishedPolicyDocument version={publishedVersion} />
          <PolicyVersionHistory documentType={documentType} versions={history} />
        </>
      ) : (
        children
      )}
    </MarketingShell>
  );
};
