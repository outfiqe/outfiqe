"use client";

import { Plus } from "lucide-react";
import { useState } from "react";

import { useAuth } from "@/features/auth/context/AuthContext";
import { PostModal } from "@/features/creator-dashboard/looks/components/PostModal";
import { cn } from "@/shared/lib/cn";

import { useExploreAuthGate } from "../hooks/useExploreAuthGate";

const FAB_POSITION_ABOVE_CHAT_LAUNCHER =
  "bottom-[calc(9rem+env(safe-area-inset-bottom))] sm:bottom-24 lg:bottom-28";
const FAB_POSITION_DEFAULT = "bottom-[calc(5.5rem+env(safe-area-inset-bottom))] lg:bottom-28";

export const AddPostButton = () => {
  const { isShopper } = useAuth();
  const { isAuthenticated, goToSignIn } = useExploreAuthGate();
  const [isComposerOpen, setIsComposerOpen] = useState(false);

  if (isAuthenticated && !isShopper) return null;

  const openComposer = () => {
    if (!isAuthenticated) {
      goToSignIn();
      return;
    }
    setIsComposerOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={openComposer}
        aria-label="Add a drop"
        className={cn(
          "fixed right-4 z-40 flex size-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground shadow-xl transition hover:scale-105 hover:bg-primary-hover active:scale-95 sm:h-14 sm:w-auto sm:px-6 lg:right-8",
          isAuthenticated ? FAB_POSITION_ABOVE_CHAT_LAUNCHER : FAB_POSITION_DEFAULT,
        )}
      >
        <Plus className="size-5 shrink-0 sm:size-6" />
        <span className="hidden text-[15px] font-semibold sm:inline">Drop</span>
      </button>

      {isShopper && <PostModal open={isComposerOpen} onClose={() => setIsComposerOpen(false)} />}
    </>
  );
};
