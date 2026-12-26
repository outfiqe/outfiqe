import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AccountSetupFlow } from "@/features/account-setup/components/AccountSetupFlow";
import {
  ACCOUNT_SETUP_NEXT_PARAM,
  ACCOUNT_SETUP_PATH,
} from "@/features/account-setup/constants/accountSetup";
import { resolveAccountSetupDestination } from "@/features/account-setup/utils/accountSetupPaths";
import { getServerSession } from "@/features/auth/api/serverAuth";

export const metadata: Metadata = { title: "Finish setting up your account" };

type WelcomePageProps = {
  searchParams: Promise<{ [ACCOUNT_SETUP_NEXT_PARAM]?: string }>;
};

const WelcomePage = async ({ searchParams }: WelcomePageProps) => {
  const { [ACCOUNT_SETUP_NEXT_PARAM]: requestedNext } = await searchParams;
  const user = await getServerSession();
  if (!user) redirect(`/login?redirect=${encodeURIComponent(ACCOUNT_SETUP_PATH)}`);
  if (!user.accountSetupRequired) redirect(resolveAccountSetupDestination(requestedNext));

  return (
    <Suspense fallback={null}>
      <AccountSetupFlow />
    </Suspense>
  );
};

export default WelcomePage;
