import { Button } from "@outfiqe/design-system";
import { Link } from "@tanstack/react-router";

import { useCrmPermissions } from "../../hooks/useCrmPermissions";
import { useCrmPromoDismissal } from "../hooks/useCrmPromoDismissal";

const PromoCard = ({ organizationId }: { organizationId: string }) => {
  const { isDismissed, dismissPromo } = useCrmPromoDismissal(organizationId);
  if (isDismissed) return null;

  return (
    <section
      aria-labelledby="crm-promo-heading"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4"
    >
      <div className="min-w-0 flex-1 basis-72">
        <h2 id="crm-promo-heading" className="font-semibold text-foreground">
          See repeat customers and follow up on sales
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          The CRM add-on keeps your customers, sales board and tasks in one place.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button asChild size="sm">
          <Link to="/crm/upgrade">Learn more</Link>
        </Button>
        <Button variant="ghost" size="sm" onClick={dismissPromo}>
          Dismiss
        </Button>
      </div>
    </section>
  );
};

export const CrmUpgradePromoCard = () => {
  const { organization } = useCrmPermissions();

  const shouldOfferCrm =
    organization !== undefined &&
    organization.linkedBrandId !== null &&
    organization.viewerIsSuperAdmin &&
    !organization.advancedFeaturesEnabled;
  if (!shouldOfferCrm) return null;

  return <PromoCard organizationId={organization.id} />;
};
