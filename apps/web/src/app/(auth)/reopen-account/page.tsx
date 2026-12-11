import type { Metadata } from "next";
import { Suspense } from "react";

import { ReopenAccountScreen } from "@/features/account-privacy/components/ReopenAccountScreen";

export const metadata: Metadata = { title: "Reopen your account" };

export const dynamic = "force-dynamic";

const ReopenAccountPage = () => (
  <Suspense fallback={null}>
    <ReopenAccountScreen />
  </Suspense>
);

export default ReopenAccountPage;
