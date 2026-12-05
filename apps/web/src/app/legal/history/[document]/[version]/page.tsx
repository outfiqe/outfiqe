import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { MarketingShell } from "@/features/marketing";
import { getPolicyVersionServer } from "@/features/policies/api/policiesServer";
import { PublishedPolicyDocument } from "@/features/policies/components/PublishedPolicyDocument";
import {
  buildPolicyPath,
  findDocumentTypeBySlug,
} from "@/features/policies/constants/policyDocuments";
import { buildPageMetadata } from "@/shared/seo";

type PolicyVersionPageProps = {
  params: Promise<{ document: string; version: string }>;
};

const FIRST_VERSION_NUMBER = 1;

export const generateMetadata = async ({ params }: PolicyVersionPageProps): Promise<Metadata> => {
  const { document, version } = await params;

  return buildPageMetadata({
    title: `Earlier version ${version}`,
    description: "An earlier version of an Outfiqe policy document.",
    path: `/legal/history/${document}/${version}`,
    noIndex: true,
  });
};

const PolicyVersionPage = async ({ params }: PolicyVersionPageProps) => {
  const { document, version } = await params;
  const documentType = findDocumentTypeBySlug(document);
  const versionNumber = Number(version);
  const isValidVersionNumber =
    Number.isInteger(versionNumber) && versionNumber >= FIRST_VERSION_NUMBER;
  if (!documentType || !isValidVersionNumber) notFound();

  const policyVersion = await getPolicyVersionServer(documentType, versionNumber);
  if (!policyVersion) notFound();

  const currentPath = buildPolicyPath(documentType);

  return (
    <MarketingShell
      width="prose"
      breadcrumbs={[
        { name: "Home", path: "/" },
        { name: policyVersion.title, path: currentPath },
        { name: `Version ${versionNumber}`, path: `/legal/history/${document}/${version}` },
      ]}
    >
      <p className="mb-6 text-sm text-muted-foreground">
        You are reading version {versionNumber}.{" "}
        <Link
          href={currentPath}
          className="font-medium text-foreground underline underline-offset-2"
        >
          Go to the current version
        </Link>
      </p>
      <PublishedPolicyDocument version={policyVersion} />
    </MarketingShell>
  );
};

export default PolicyVersionPage;
