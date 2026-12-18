"use client";

import { toast } from "@outfiqe/design-system";
import { useState } from "react";

import { useAuth } from "@/features/auth/context/AuthContext";
import { shareOrCopyLink } from "@/features/pwa";

import { useLookComments } from "../../comments/hooks/useLookComments";
import type { FeedPost } from "../../feed/api/exploreFeedSchemas";
import { useExploreAuthGate } from "../../hooks/useExploreAuthGate";
import { useFollowCreator } from "../../suggestions/hooks/useFollowCreator";
import { lookPermalinkPath } from "../utils/lookPermalink";
import { useLikeLook } from "./useLikeLook";
import { useReportContent } from "./useReportContent";
import { useReportTag } from "./useReportTag";
import { useSaveLook } from "./useSaveLook";

const WORK_ACCOUNT_CANNOT_SAVE_MESSAGE = "Staff and rider accounts can't stash drops.";

const WORK_ACCOUNT_CANNOT_LIKE_MESSAGE =
  "Staff and rider accounts can't cheriq drops — this keeps trending and payouts based on real audience activity.";

export const usePostCardState = ({ id, creator, caption, taggedProducts }: FeedPost) => {
  const { state, isWorkAccount } = useAuth();
  const { isAuthenticated, gated } = useExploreAuthGate();
  const likeMutation = useLikeLook();
  const saveMutation = useSaveLook();
  const followMutation = useFollowCreator();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const reportMutation = useReportContent(() => setReportOpen(false));
  const [tagReportOpen, setTagReportOpen] = useState(false);
  const tagReportMutation = useReportTag(() => setTagReportOpen(false));
  const hasTaggedProducts = taggedProducts.length > 0;

  const isOwnPost = state.user?.id === creator.id;
  const likeDisabledReason = isWorkAccount ? WORK_ACCOUNT_CANNOT_LIKE_MESSAGE : undefined;
  const saveDisabledReason = isWorkAccount ? WORK_ACCOUNT_CANNOT_SAVE_MESSAGE : undefined;

  const { comments, draft, setDraft, submitComment } = useLookComments(id, commentsOpen);

  const shareLook = async () => {
    const outcome = await shareOrCopyLink({
      title: `${creator.name}'s look on Outfiqe`,
      text: caption ?? `See what @${creator.handle} is wearing`,
      url: `${window.location.origin}${lookPermalinkPath(creator.handle, id)}`,
    });
    if (outcome === "copied") toast.success("Link copied");
    if (outcome === "failed") toast.error("Couldn't share or copy the link");
  };

  return {
    isAuthenticated,
    isOwnPost,
    isWorkAccount,
    likeDisabledReason,
    saveDisabledReason,
    taggedProducts,
    gated,
    likeMutation,
    saveMutation,
    followMutation,
    shareLook,
    commentsOpen,
    setCommentsOpen,
    draft,
    setDraft,
    comments,
    submitComment,
    reportOpen,
    setReportOpen,
    reportMutation,
    hasTaggedProducts,
    tagReportOpen,
    setTagReportOpen,
    tagReportMutation,
  };
};
