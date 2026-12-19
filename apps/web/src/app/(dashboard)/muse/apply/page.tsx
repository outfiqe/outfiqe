import type { Metadata } from "next";

import { MUSE_APPLY_PATH, MuseApplicationPage } from "@/features/muse-application";

import { requireDashboardSession } from "../../requireDashboardSession";

export const metadata: Metadata = {
  title: "Apply to become a muse",
  robots: { index: false, follow: false },
};

const MuseApplyPage = async () => {
  await requireDashboardSession(MUSE_APPLY_PATH);

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-display text-2xl font-bold text-foreground">Apply to become a muse</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Muses share their looks, tag what they wear and earn when someone buys through a drop. Reach
        the requirements below, apply in one step and our team will review your Outfiqe profile.
      </p>
      <div className="mt-8">
        <MuseApplicationPage />
      </div>
    </div>
  );
};

export default MuseApplyPage;
