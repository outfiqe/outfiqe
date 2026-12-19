import type { Metadata } from "next";

import { MUSE_APPLY_PATH, MuseApplicationPage } from "@/features/muse-application";

import { requireDashboardSession } from "../../requireDashboardSession";

export const metadata: Metadata = {
  title: "Apply to become a muse",
  robots: { index: false, follow: false },
};

const MuseApplyPage = async () => {
  const { user } = await requireDashboardSession(MUSE_APPLY_PATH);
  const { id, name, email } = user;

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-display text-2xl font-bold text-foreground">Apply to become a muse</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Muses share their looks, tag what they wear and earn when someone buys through a drop. Tell
        us a bit about you and our team will take a look.
      </p>
      <div className="mt-8">
        <MuseApplicationPage applicant={{ id, name, email }} />
      </div>
    </div>
  );
};

export default MuseApplyPage;
