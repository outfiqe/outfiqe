"use client";

import { Skeleton } from "@outfiqe/design-system";

import { useAuth } from "@/features/auth/context/AuthContext";
import { AppImage } from "@/shared/components/AppImage";
import { getAvatarColor, initialsFor } from "@/shared/lib/avatarColor";
import { cn } from "@/shared/lib/cn";

const COMMENT_AVATAR_SIZE = "32px";

import type { FeedComment } from "../../feed/api/exploreFeedSchemas";
import { CommentThread } from "./CommentThread";

type PostCommentsSectionProps = {
  lookId: string;
  isLoading: boolean;
  comments: FeedComment[] | undefined;
  isAuthenticated: boolean;
  draft: string;
  onDraftChange: (value: string) => void;
  onSubmit: () => void;
  className?: string;
  composerClassName?: string;
};

export type CommentAvatarProps = {
  userId: string;
  name: string;
  avatarUrl: string | null;
};

export const CommentAvatar = ({ userId, name, avatarUrl }: CommentAvatarProps) => (
  <span
    aria-hidden
    className="relative flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-[11px] font-bold text-white"
    style={avatarUrl ? undefined : { backgroundColor: getAvatarColor(userId) }}
  >
    {avatarUrl ? (
      <AppImage src={avatarUrl} alt="" fill sizes={COMMENT_AVATAR_SIZE} />
    ) : (
      initialsFor(name)
    )}
  </span>
);

export const PostCommentsSection = ({
  lookId,
  isLoading,
  comments,
  isAuthenticated,
  draft,
  onDraftChange,
  onSubmit,
  className,
  composerClassName,
}: PostCommentsSectionProps) => {
  const { state, isWorkAccount } = useAuth();
  const currentUser = state.user;

  return (
    <div className={className}>
      {isLoading && (
        <div className="space-y-2" role="status" aria-label="Loading chimes">
          <Skeleton className="h-3 w-4/5" />
          <Skeleton className="h-3 w-3/5" />
        </div>
      )}
      {comments?.length === 0 && (
        <p className="text-[12px] text-muted-foreground">No chimes yet.</p>
      )}
      <ul className="flex flex-col gap-5">
        {comments?.map((comment) => (
          <CommentThread
            key={comment.id}
            lookId={lookId}
            comment={comment}
            isAuthenticated={isAuthenticated}
          />
        ))}
      </ul>

      {!isWorkAccount && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
          className={cn("mt-5 flex items-center gap-3", composerClassName)}
        >
          {currentUser && (
            <CommentAvatar
              userId={currentUser.id}
              name={currentUser.name}
              avatarUrl={currentUser.avatarUrl}
            />
          )}
          <input
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            placeholder={isAuthenticated ? "Add a chime…" : "Sign in to chime"}
            disabled={!isAuthenticated}
            className={cn(
              "min-w-0 flex-1 rounded-full border border-transparent bg-muted px-3.5 py-2 text-[13px] outline-none focus:border-foreground",
              "disabled:opacity-60",
            )}
          />
          <button
            type="submit"
            disabled={!isAuthenticated || !draft.trim()}
            className="shrink-0 cursor-pointer rounded-full bg-foreground px-3.5 py-2 text-[12.5px] font-semibold text-background disabled:cursor-default disabled:opacity-40"
          >
            Chime
          </button>
        </form>
      )}
    </div>
  );
};
