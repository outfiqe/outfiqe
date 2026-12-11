import type { Metadata } from "next";
import { Suspense } from "react";

import { ClosurePayoutDetailsScreen } from "@/features/closure-payout-details/components/ClosurePayoutDetailsScreen";

export const metadata: Metadata = {
  title: "Send your bank details",
  referrer: "no-referrer",
};

export const dynamic = "force-dynamic";

const ClosurePayoutDetailsPage = () => (
  <Suspense fallback={null}>
    <ClosurePayoutDetailsScreen />
  </Suspense>
);

export default ClosurePayoutDetailsPage;
