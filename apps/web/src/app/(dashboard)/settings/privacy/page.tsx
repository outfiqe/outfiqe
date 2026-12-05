import type { Metadata } from "next";

import { PrivacySettings } from "@/features/account-privacy/components/PrivacySettings";

import { requireAuthedSession } from "../../requireDashboardSession";

export const metadata: Metadata = { title: "Privacy" };

const DashboardPrivacyPage = async () => {
  await requireAuthedSession("/settings/privacy");

  return (
    <div className="max-w-xl">
      <h1 className="font-display text-2xl font-bold text-foreground">Privacy</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Your documents, your data and your account.
      </p>
      <PrivacySettings />
    </div>
  );
};

export default DashboardPrivacyPage;
