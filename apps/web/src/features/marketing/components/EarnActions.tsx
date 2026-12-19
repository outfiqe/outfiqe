"use client";

import { Button } from "@outfiqe/design-system";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { useAuth } from "@/features/auth";
import { PostModal } from "@/features/creator-dashboard/looks/components/PostModal";
import { MUSE_APPLY_PATH } from "@/features/muse-application/constants/museApplication.constants";

const SIGN_UP_PATH = "/register";

export const EarnActions = () => {
  const { isAuthenticated, isShopper } = useAuth();
  const [isComposerOpen, setIsComposerOpen] = useState(false);

  if (isAuthenticated && !isShopper) return null;

  if (!isAuthenticated) {
    return (
      <div className="mt-8 flex flex-wrap gap-3">
        <Button asChild>
          <Link href={SIGN_UP_PATH}>
            Create your account
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/explore">See looks on Outfiqe</Link>
        </Button>
      </div>
    );
  }

  return (
    <>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button type="button" onClick={() => setIsComposerOpen(true)}>
          Share your first look
          <ArrowRight className="size-4" aria-hidden />
        </Button>
        <Button asChild variant="outline">
          <Link href={MUSE_APPLY_PATH}>See your path to muse</Link>
        </Button>
      </div>
      <PostModal open={isComposerOpen} onClose={() => setIsComposerOpen(false)} />
    </>
  );
};
