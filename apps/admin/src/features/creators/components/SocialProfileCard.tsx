import { MUSE_SOCIAL_PLATFORM_LABELS } from "@outfiqe/utils";

import type { MuseApplicationDetail } from "../api/creatorsSchemas";
import { isSecureUrl } from "../utils/museApplication.utils";
import { MuseApplicationSection } from "./MuseApplicationSection";

export const SocialProfileCard = ({
  socialProfile,
}: {
  socialProfile: NonNullable<MuseApplicationDetail["socialProfile"]>;
}) => {
  const { platform, handle, profileUrl } = socialProfile;

  return (
    <MuseApplicationSection title="Social profile">
      <dl className="grid gap-1 text-sm">
        <div className="flex gap-2">
          <dt className="text-muted-foreground">Platform</dt>
          <dd className="text-foreground">{MUSE_SOCIAL_PLATFORM_LABELS[platform]}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">Handle</dt>
          <dd className="text-foreground">{handle}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">Link</dt>
          <dd className="break-all text-foreground">{profileUrl}</dd>
        </div>
      </dl>
      {isSecureUrl(profileUrl) && (
        <a
          href={profileUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="inline-flex text-sm font-medium text-primary-strong underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Open profile
        </a>
      )}
    </MuseApplicationSection>
  );
};
