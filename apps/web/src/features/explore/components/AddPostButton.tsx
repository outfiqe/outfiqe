"use client";

import { Modal } from "@outfiqe/design-system";
import { isStaffUserRole } from "@outfiqe/utils";
import { Plus } from "lucide-react";
import { useState } from "react";

import { useAuth } from "@/features/auth/context/AuthContext";
import { CreatorStatus, UserRole } from "@/features/auth/types";
import { ApplyAsCreatorButton } from "@/features/creator-dashboard/components/ApplyAsCreatorButton";
import { PostModal } from "@/features/creator-dashboard/looks/components/PostModal";
import { cn } from "@/shared/lib/cn";

import { useExploreAuthGate } from "../hooks/useExploreAuthGate";

const COMPOSE_TARGET = {
  LOOK: "look",
  BECOME_CREATOR: "become_creator",
} as const;

const FAB_POSITION_ABOVE_CHAT_LAUNCHER =
  "bottom-[calc(9rem+env(safe-area-inset-bottom))] sm:bottom-24 lg:bottom-28";
const FAB_POSITION_DEFAULT = "bottom-[calc(5.5rem+env(safe-area-inset-bottom))] lg:bottom-28";

const renderApplicationLink = (creatorStatus: CreatorStatus) => {
  if (creatorStatus === CreatorStatus.PENDING) {
    return <ApplyAsCreatorButton label="View application" variant="outline" />;
  }
  if (creatorStatus === CreatorStatus.REJECTED) {
    return <ApplyAsCreatorButton label="See details" variant="outline" />;
  }
  return <ApplyAsCreatorButton />;
};

type ComposeTarget = (typeof COMPOSE_TARGET)[keyof typeof COMPOSE_TARGET] | null;

export const AddPostButton = () => {
  const { state } = useAuth();
  const { isAuthenticated, goToSignIn } = useExploreAuthGate();
  const [target, setTarget] = useState<ComposeTarget>(null);

  const creatorStatus = state.user?.creatorStatus ?? CreatorStatus.NONE;
  const isApprovedCreator = creatorStatus === CreatorStatus.APPROVED;
  const isBrandOwner = state.user?.role === UserRole.BRAND_OWNER;
  const isStaff = isStaffUserRole(state.user?.role);
  const close = () => setTarget(null);

  if (isBrandOwner || isStaff) return null;

  const handleClick = () => {
    if (!isAuthenticated) {
      goToSignIn();
      return;
    }
    setTarget(isApprovedCreator ? COMPOSE_TARGET.LOOK : COMPOSE_TARGET.BECOME_CREATOR);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Add a drop"
        className={cn(
          "fixed right-4 z-40 flex size-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground shadow-xl transition hover:scale-105 hover:bg-primary-hover active:scale-95 sm:h-14 sm:w-auto sm:px-6 lg:right-8",
          isAuthenticated ? FAB_POSITION_ABOVE_CHAT_LAUNCHER : FAB_POSITION_DEFAULT,
        )}
      >
        <Plus className="size-5 shrink-0 sm:size-6" />
        <span className="hidden text-[15px] font-semibold sm:inline">Drop</span>
      </button>

      {isApprovedCreator && <PostModal open={target === COMPOSE_TARGET.LOOK} onClose={close} />}

      {target === COMPOSE_TARGET.BECOME_CREATOR && (
        <Modal
          open
          onClose={close}
          title={
            creatorStatus === CreatorStatus.PENDING ? "Application under review" : "Become a muse"
          }
        >
          <p className="text-sm text-muted-foreground">
            {creatorStatus === CreatorStatus.PENDING
              ? "We're looking at your muse application. We'll email you once it's reviewed."
              : "Apply to drop your fits, tag the pieces you're wearing, and get credit when someone buys through your drop."}
          </p>
          <div className="mt-4">{renderApplicationLink(creatorStatus)}</div>
        </Modal>
      )}
    </>
  );
};
