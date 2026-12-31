import { FooterAskAi } from "./FooterAskAi";
import { FooterCareLabel } from "./FooterCareLabel";
import { FooterClothingRail } from "./FooterClothingRail";
import { FOOTER_TAGLINE } from "./siteFooter.constants";

export const SiteFooter = () => (
  <footer className="light-surface mt-10 overflow-hidden bg-primary-foreground px-4 pt-14 text-background sm:px-6 md:mt-16 md:pt-20 lg:px-10">
    <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
      <p className="font-display text-[clamp(2.75rem,9vw,7.25rem)] font-extrabold leading-[0.9] tracking-tighter">
        Wear it <span className="ml-[0.7em] block text-primary">your way.</span>
      </p>
      <div className="flex flex-col gap-5 lg:pb-3">
        <p className="max-w-xs text-sm leading-relaxed text-background/75">{FOOTER_TAGLINE}</p>
        <FooterAskAi />
      </div>
    </div>

    <div className="mt-11">
      <FooterClothingRail />
    </div>

    <div className="mt-14 flex flex-col gap-10 pb-24 lg:flex-row lg:items-end lg:justify-between lg:pb-0">
      <div className="min-w-0 lg:pb-10">
        <FooterCareLabel />
      </div>
      <p
        aria-hidden
        className="-mb-[0.09em] select-none whitespace-nowrap font-display text-[clamp(4.75rem,17vw,15.5rem)] font-extrabold leading-[0.72] tracking-[-0.06em] text-primary"
      >
        outfiqe.
      </p>
    </div>
  </footer>
);
