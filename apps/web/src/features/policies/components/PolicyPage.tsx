import type { PolicyDocumentType } from "@outfiqe/types";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { MarketingShell } from "@/features/marketing";
import type { Breadcrumb } from "@/shared/seo";

import { getCurrentPolicyServer, getPolicyHistoryServer } from "../api/policiesServer";
import { buildPolicyPath } from "../constants/policyDocuments";
import { PolicyUnavailableNotice } from "./PolicyUnavailableNotice";
import { PolicyVersionHistory } from "./PolicyVersionHistory";
import { PublishedPolicyDocument } from "./PublishedPolicyDocument";

type PolicyPageProps = {
  documentType: PolicyDocumentType;
  breadcrumbs: Breadcrumb[];
  children: ReactNode;
};

export const PolicyPage = async ({ documentType, breadcrumbs, children }: PolicyPageProps) => {
  const currentPolicy = await getCurrentPolicyServer(documentType);
  if (currentPolicy.status === "unavailable") await connection();
  const history =
    currentPolicy.status === "current" ? await getPolicyHistoryServer(documentType) : null;

  return (
    <MarketingShell width="prose" breadcrumbs={breadcrumbs}>
      {currentPolicy.status === "current" ? (
        <>
          <PublishedPolicyDocument version={currentPolicy.policy} />
          <PolicyVersionHistory documentType={documentType} versions={history} />
        </>
      ) : (
        <>
          {currentPolicy.status === "unavailable" && (
            <PolicyUnavailableNotice retryPath={buildPolicyPath(documentType)} />
          )}
          {children}
        </>
      )}
    </MarketingShell>
  );
};
