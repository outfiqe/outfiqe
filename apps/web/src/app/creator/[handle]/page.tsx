import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { MobileTabBar } from "@/components/MobileTabBar";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import {
  CreatorProfile,
  CreatorProfilePageSkeleton,
  getCreatorProfileServerPublic,
} from "@/features/creator-profile";
import { MAIN_KEEPS_FOOTER_BELOW_FOLD_CLASS_NAME } from "@/shared/lib/pageMain";
import { Breadcrumbs, buildPageMetadata, JsonLd, profilePageSchema } from "@/shared/seo";

interface CreatorPageProps {
  params: Promise<{ handle: string }>;
}

const describeCreator = (creator: {
  name: string;
  handle: string;
  isMuse: boolean;
  postsCount: number;
  taggedPiecesCount: number;
}): string =>
  creator.isMuse
    ? `${creator.postsCount} looks from ${creator.name} (@${creator.handle}), tagging ${creator.taggedPiecesCount} products from Nepali brands. Shop the exact pieces from every look.`
    : `${creator.postsCount} looks from ${creator.name} (@${creator.handle}) on Outfiqe.`;

const MEMBER_PROFILE_ROBOTS = { index: false, follow: true } as const;

export const generateMetadata = async ({ params }: CreatorPageProps): Promise<Metadata> => {
  const { handle } = await params;
  const creator = await getCreatorProfileServerPublic(handle);

  if (!creator) {
    return buildPageMetadata({
      title: "Profile not found",
      description: "This profile is not available on Outfiqe.",
      path: `/creator/${handle}`,
      noIndex: true,
    });
  }

  const metadata = buildPageMetadata({
    title: `${creator.name}'s looks (@${creator.handle})`,
    description: describeCreator(creator),
    path: `/creator/${creator.handle}`,
    ogType: "profile",
    image: creator.avatarUrl ? { url: creator.avatarUrl, alt: creator.name } : undefined,
    keywords: creator.isMuse
      ? [creator.name, `@${creator.handle}`, "Nepali fashion muse", "muse looks"]
      : [creator.name, `@${creator.handle}`],
  });

  return creator.isMuse ? metadata : { ...metadata, robots: MEMBER_PROFILE_ROBOTS };
};

const CreatorPage = async ({ params }: CreatorPageProps) => {
  const { handle } = await params;
  const creator = await getCreatorProfileServerPublic(handle);
  if (!creator) notFound();

  const path = `/creator/${creator.handle}`;

  return (
    <div className="pb-20 lg:pb-0">
      <SiteHeader />
      <main className={MAIN_KEEPS_FOOTER_BELOW_FOLD_CLASS_NAME}>
        <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6 sm:pt-6 lg:px-8">
          <Breadcrumbs
            crumbs={[
              { name: "Home", path: "/" },
              ...(creator.isMuse ? [{ name: "Muses", path: "/leaderboard/creators" }] : []),
              { name: creator.name, path },
            ]}
          />
        </div>
        <Suspense fallback={<CreatorProfilePageSkeleton />}>
          <CreatorProfile creator={creator} />
        </Suspense>
      </main>
      <SiteFooter />
      <MobileTabBar />
      <JsonLd
        id="creator-jsonld"
        data={profilePageSchema({
          name: creator.name,
          handle: creator.handle,
          path,
          image: creator.avatarUrl,
        })}
      />
    </div>
  );
};

export default CreatorPage;
