"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { UserRole } from "@/features/auth/types";
import { PostModal } from "@/features/creator-dashboard/looks/components/PostModal";
import { useSharedPhoto } from "@/features/pwa";

type ShareTargetComposerProps = {
  role: UserRole;
};

const InfoMessage = ({ title, description }: { title: string; description: string }) => (
  <div className="mx-auto max-w-md px-4 py-10 text-center">
    <h1 className="font-display text-lg font-bold text-foreground">{title}</h1>
    <p className="mt-2 text-sm text-muted-foreground">{description}</p>
  </div>
);

export const ShareTargetComposer = ({ role }: ShareTargetComposerProps) => {
  const router = useRouter();
  const { data: sharedPhoto, isLoading } = useSharedPhoto();
  const [isOpen, setIsOpen] = useState(true);

  const close = () => {
    setIsOpen(false);
    router.replace("/explore");
  };

  if (isLoading) return null;

  if (role !== UserRole.CUSTOMER) {
    return (
      <InfoMessage
        title="Posting is for shopper accounts"
        description="Sign in with your shopper account to share a look from another app."
      />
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
