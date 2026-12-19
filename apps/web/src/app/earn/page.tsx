import type { Metadata } from "next";

import {
  EARN_FAQS,
  EARN_MUSE_PERKS,
  EARN_STEPS,
  EarnActions,
  FaqAccordion,
  FeatureGrid,
  MarketingHero,
  MarketingSection,
  MarketingShell,
  StepList,
} from "@/features/marketing";
import { buildPageMetadata } from "@/shared/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Earn while you dress",
  description:
    "Your style has value. Share your outfits on Outfiqe, grow your audience, then apply to become a muse and earn commission on the pieces you tag.",
  path: "/earn",
  keywords: ["earn money from outfits Nepal", "fashion muse Nepal", "Outfiqe muse programme"],
});

const EarnPage = () => (
  <MarketingShell
    breadcrumbs={[
      { name: "Home", path: "/" },
      { name: "Earn while you dress", path: "/earn" },
    ]}
  >
    <MarketingHero
      eyebrow="Earn while you dress"
      title="Your style has value."
      lede="Share the outfits you already wear. Build an audience on Outfiqe, and when you are ready, apply to become a muse and earn from the pieces you tag."
    >
      <EarnActions />
    </MarketingHero>

    <MarketingSection heading="How it works">
      <StepList steps={EARN_STEPS} />
    </MarketingSection>

    <MarketingSection heading="What muses get">
      <FeatureGrid items={EARN_MUSE_PERKS} columns={2} />
    </MarketingSection>

    <MarketingSection heading="What we look for">
      <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
        A growing audience and steady posting on Outfiqe. We review every application, and what we
        look for can change as the community grows.
      </p>
    </MarketingSection>

    <MarketingSection heading="Common questions">
      <FaqAccordion entries={EARN_FAQS} withSchema schemaId="earn-faq-jsonld" />
    </MarketingSection>

    <MarketingSection heading="Ready when you are">
      <EarnActions />
    </MarketingSection>
  </MarketingShell>
);

export default EarnPage;
