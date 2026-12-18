import { Button } from "@outfiqe/design-system";
import { Link } from "@tanstack/react-router";

const HEADING_ID = "brand-section-no-access-heading";

type BrandSectionNoAccessProps = {
  isBrandWorkspace: boolean;
};

export const BrandSectionNoAccess = ({ isBrandWorkspace }: BrandSectionNoAccessProps) => (
  <section
    aria-labelledby={HEADING_ID}
    className="rounded-2xl border border-border bg-card p-6 sm:p-8"
  >
    <h1 id={HEADING_ID} className="font-display text-2xl font-bold text-foreground">
      You don&apos;t have access to this page
    </h1>
    <p className="mt-2 max-w-prose text-sm text-muted-foreground">
      {isBrandWorkspace
        ? "Your role in this workspace doesn't include this part of the brand. Ask the brand owner to update your role if you need it."
        : "This page is only available inside a brand's workspace."}
    </p>
    <Button asChild className="mt-5">
      <Link to="/crm">Go to the workspace home</Link>
    </Button>
  </section>
);
