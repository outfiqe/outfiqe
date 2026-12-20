import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { UserRole } from "@/features/auth/types";
import { BrandComplianceView } from "@/features/brand-compliance";

import { requireDashboardSession } from "../requireDashboardSession";

export const metadata: Metadata = { title: "Compliance" };

const DashboardCompliancePage = async () => {
  const { user } = await requireDashboardSession("/compliance");
  if (user.role !== UserRole.BRAND_OWNER) redirect("/profile");

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-2xl font-bold text-foreground">Compliance</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Your business details, agreement and selling status.
      </p>
      <BrandComplianceView />
    </div>
  );
};

export default DashboardCompliancePage;
