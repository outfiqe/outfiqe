import { Suspense } from "react";

import { CookieSettingsButton } from "@/features/analytics";

import { FooterBusinessDetails } from "./FooterBusinessDetails";
import { FOOTER_COMMISSION_DISCLOSURE } from "./siteFooter.constants";

export const FooterCareLabel = () => (
  <div className="flex max-w-md flex-col xl:w-fit xl:max-w-xl items-start gap-3 border-y-[3px] border-dashed border-muted-foreground/50 bg-card px-5 py-4 text-xs leading-relaxed text-muted-foreground">
    <p className="text-sm font-bold text-foreground">Care label</p>
    <Suspense fallback={null}>
      <FooterBusinessDetails />
    </Suspense>
    <p className="max-w-sm">{FOOTER_COMMISSION_DISCLOSURE}</p>
    <p>&copy; {new Date().getFullYear()} Outfiqe. All rights reserved.</p>
    <CookieSettingsButton />
  </div>
);
