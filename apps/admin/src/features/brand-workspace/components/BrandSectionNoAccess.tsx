import { Button } from "@outfiqe/design-system";
import { Link } from "@tanstack/react-router";

const HEADING_ID = "brand-section-no-access-heading";
const NO_ACCESS_HEADING = "You don't have access to this page";
const AWAITING_BRAND_OWNER_HEADING = "Waiting for the brand owner";
const AWAITING_BRAND_OWNER_MESSAGE =
  "This workspace doesn't have its brand owner yet. Brand pages open once the owner accepts the hand-off.";
const NO_ROLE_ACCESS_MESSAGE =
  "Your role in this workspace doesn't include this part of the brand. Ask the brand owner to update your role if you need it.";
const NOT_A_BRAND_WORKSPACE_MESSAGE = "This page is only available inside a brand's workspace.";

const resolveMessage = (isBrandWorkspace: boolean, isAwaitingBrandOwner: boolean): string => {
  if (isAwaitingBrandOwner) return AWAITING_BRAND_OWNER_MESSAGE;
  return isBrandWorkspace ? NO_ROLE_ACCESS_MESSAGE : NOT_A_BRAND_WORKSPACE_MESSAGE;
};

type BrandSectionNoAccessProps = {
  isBrandWorkspace: boolean;
  isAwaitingBrandOwner?: boolean;
};

export const BrandSectionNoAccess = ({
  isBrandWorkspace,
  isAwaitingBrandOwner = false,
}: BrandSectionNoAccessProps) => (
  <section
    aria-labelledby={HEADING_ID}
    className="rounded-2xl border border-border bg-card p-6 sm:p-8"
  >
    <h1 id={HEADING_ID} className="font-display text-2xl font-bold text-foreground">
      {isAwaitingBrandOwner ? AWAITING_BRAND_OWNER_HEADING : NO_ACCESS_HEADING}
    </h1>
    <p className="mt-2 max-w-prose text-sm text-muted-foreground">
      {resolveMessage(isBrandWorkspace, isAwaitingBrandOwner)}
    </p>
    <Button asChild className="mt-5">
      <Link to="/crm">Go to the workspace home</Link>
    </Button>
  </section>
);
