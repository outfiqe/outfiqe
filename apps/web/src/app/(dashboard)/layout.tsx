import type { Metadata } from "next";
import type { ReactNode } from "react";

import { DashboardShell } from "@/components/DashboardShell";
import { ComplianceBanner } from "@/features/brand-compliance";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

const DashboardLayout = ({ children }: { children: ReactNode }) => (
  <DashboardShell>
    <ComplianceBanner />
    {children}
  </DashboardShell>
);

export default DashboardLayout;
