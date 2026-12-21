import {
  BUSINESS_DETAILS_GAP_MESSAGES,
  type BusinessDetailsGap,
  PICKUP_ADDRESS_REQUIRED_MESSAGE,
} from "@outfiqe/utils";
import { Link } from "@tanstack/react-router";

import { buildBrandCompliancePageUrl } from "@/lib/mainSiteUrl";

const ASK_PICKUP_MANAGER_MESSAGE = "Ask someone who manages pickup locations to set this up.";

const NOTICE_CLASSES =
  "mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm text-foreground";

const NOTICE_LINK_CLASSES = "font-semibold text-primary-strong underline-offset-4 hover:underline";

type ProductUploadNoticesProps = {
  businessDetailsGap: BusinessDetailsGap | null;
  needsCoveredPickupLocation: boolean;
  canManagePickupLocations: boolean;
};

export const ProductUploadNotices = ({
  businessDetailsGap,
  needsCoveredPickupLocation,
  canManagePickupLocations,
}: ProductUploadNoticesProps) => (
  <>
    {businessDetailsGap && (
      <div role="status" className={NOTICE_CLASSES}>
        <p>{BUSINESS_DETAILS_GAP_MESSAGES[businessDetailsGap]}</p>
        <a href={buildBrandCompliancePageUrl()} className={NOTICE_LINK_CLASSES}>
          Open business details
        </a>
      </div>
    )}
    {needsCoveredPickupLocation && (
      <div role="status" className={NOTICE_CLASSES}>
        <p>{PICKUP_ADDRESS_REQUIRED_MESSAGE}</p>
        {canManagePickupLocations ? (
          <Link to="/brand/pickup-locations" className={NOTICE_LINK_CLASSES}>
            Set up pickup location
          </Link>
        ) : (
          <p className="text-muted-foreground">{ASK_PICKUP_MANAGER_MESSAGE}</p>
        )}
      </div>
    )}
  </>
);
