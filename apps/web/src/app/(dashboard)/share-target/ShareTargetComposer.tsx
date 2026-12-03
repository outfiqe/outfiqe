"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";

import { CreatorStatus } from "@/features/auth/types";
import { ApplyAsCreatorButton } from "@/features/creator-dashboard/components/ApplyAsCreatorButton";
import { PostModal } from "@/features/creator-dashboard/looks/components/PostModal";
import { useSharedPhoto } from "@/features/pwa";

type ShareTargetComposerProps = {
  creatorStatus: CreatorStatus;
};

type InfoMessageProps = { title: string; description: string; action?: ReactNode };

const InfoMessage = ({ title, description, action }: InfoMessageProps) => (
  <div className="mx-auto max-w-md px-4 py-10 text-center">
    <h1 className="font-display text-lg font-bold text-foreground">{title}</h1>
    <p className="mt-2 text-sm text-muted-foreground">{description}</p>
    {action && <div className="mt-4 flex justify-center">{action}</div>}
  </div>
);

export const ShareTargetComposer = ({ creatorStatus }: ShareTargetComposerProps) => {
  const router = useRouter();
  const { data: sharedPhoto, isLoading } = useSharedPhoto();
  const [isOpen, setIsOpen] = useState(true);

  const close = () => {
    setIsOpen(false);
    router.replace("/explore");
  };

  if (isLoading) return null;

  if (creatorStatus === CreatorStatus.PENDING) {
    return (
      <InfoMessage
        title="Application under review"
        description="We're looking at your muse application. We'll email you once it's reviewed."
        action={<ApplyAsCreatorButton label="View application" variant="outline" />}
      />
    );
  }

  if (creatorStatus !== CreatorStatus.APPROVED) {
    return (
      <div className="mx-auto max-w-md px-4 py-10 text-center">
        <h1 className="font-display text-lg font-bold text-foreground">Become a muse to drop</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Apply to drop your fits, tag the pieces you&apos;re wearing, and get credit when someone
          buys through your drop.
        </p>
        <div className="mt-4 flex justify-center">
          {creatorStatus === CreatorStatus.REJECTED ? (
            <ApplyAsCreatorButton label="See details" variant="outline" />
          ) : (
            <ApplyAsCreatorButton />
          )}
        </div>
      </div>
    );
  }

  if (!sharedPhoto) {
    return (
      <InfoMessage
        title="Nothing was shared"
        description="Share a photo into Outfiqe from another app to start a new look here."
      />
    );
  }

  return <PostModal open={isOpen} onClose={close} initialPhotoFile={sharedPhoto} />;
};
