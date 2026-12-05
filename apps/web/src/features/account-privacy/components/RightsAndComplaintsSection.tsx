"use client";

import Link from "next/link";

import { BusinessDetailList } from "@/features/business-details/components/BusinessDetailList";
import { useBusinessDetails } from "@/features/business-details/hooks/useBusinessDetails";
import { groupBusinessDetails } from "@/features/business-details/utils/groupBusinessDetails";

import { PrivacySection } from "./PrivacySection";

export const RightsAndComplaintsSection = () => {
  const { data: businessDetails = {} } = useBusinessDetails();
  const { grievanceRows } = groupBusinessDetails(businessDetails);

  return (
    <PrivacySection
      title="Your rights and complaints"
      description="Ask about your information, raise a complaint, or follow up on an order."
    >
      <ul className="space-y-1.5 text-sm">
        <li>
          <Link href="/support" className="font-medium text-foreground underline">
            Contact support or raise a complaint
          </Link>
        </li>
        <li>
          <Link href="/orders" className="font-medium text-foreground underline">
            Your orders and refunds
          </Link>
        </li>
      </ul>
      {grievanceRows.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-1.5 text-sm font-medium text-foreground">Grievance officer</h3>
          <BusinessDetailList rows={grievanceRows} />
        </div>
      )}
    </PrivacySection>
  );
};
