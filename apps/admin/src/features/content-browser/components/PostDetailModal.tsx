import { Badge, Button, Modal } from "@outfiqe/design-system";
import { formatDate, POST_LAYOUT_ASPECT } from "@outfiqe/utils";

import {
  LOOK_CATEGORY_LABEL,
  LOOK_DISCOVERY_STATUS_LABEL,
  LOOK_DISCOVERY_STATUS_TONE,
} from "@/lib/lookDiscovery.constants";

import type { AdminLook, LookDiscoveryStatusValue } from "../api/contentBrowserSchemas";
import { PostCommentsPanel } from "./PostCommentsPanel";

const WEB_URL = import.meta.env.VITE_WEB_URL ?? "http://localhost:3000";

export type StaffSettableDiscoveryStatus = Extract<
  LookDiscoveryStatusValue,
  "ELIGIBLE" | "SUPPRESSED"
>;

type PostDetailModalProps = {
  look: AdminLook;
  onClose: () => void;
  onDeletePost: () => void;
  canModerateDiscovery: boolean;
  onChangeDiscovery: (nextStatus: StaffSettableDiscoveryStatus) => void;
  onDeleteComment: (commentId: string, preview: string) => void;
  deletingCommentId: string | null;
};

export const PostDetailModal = ({
  look,
  onClose,
  onDeletePost,
  canModerateDiscovery,
  onChangeDiscovery,
  onDeleteComment,
  deletingCommentId,
}: PostDetailModalProps) => {
  const {
    id,
    imageUrl,
    layout,
    caption,
    category,
    discoveryStatus,
    creator,
    likeCount,
    commentCount,
    saveCount,
    createdAt,
  } = look;

  return (
    <Modal
      open
      onClose={onClose}
      ariaLabel={`Drop by @${creator.handle}`}
      className="h-dvh max-h-dvh rounded-none sm:h-auto sm:max-h-[85vh] sm:max-w-4xl sm:rounded-2xl"
    >
      <div className="-mx-6 -my-5 flex flex-col sm:h-[32rem] sm:flex-row">
        <div
          className="shrink-0 border-b border-border bg-muted bg-cover bg-center sm:h-full sm:w-95 sm:border-b-0 sm:border-r"
          style={{
            aspectRatio: String(POST_LAYOUT_ASPECT[layout]),
            backgroundImage: `url(${imageUrl})`,
          }}
        />

        <div className="flex min-h-0 flex-1 flex-col sm:overflow-y-auto">
          <div className="shrink-0 border-b border-border px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-foreground">@{creator.handle}</p>
              {creator.contentFlagCount > 0 && (
                <Badge showDot={false} tone="negative">
                  {creator.contentFlagCount} prior removal
                  {creator.contentFlagCount === 1 ? "" : "s"}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {likeCount} cheriqs &middot; {commentCount} chimes &middot; {saveCount} stashes
              &middot; {formatDate(createdAt)} &middot;{" "}
              <a
                href={`${WEB_URL}/creator/${creator.handle}?look=${id}`}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2 hover:text-foreground"
              >
                View drop
              </a>
            </p>
          </div>

          <div className="px-4 py-3.5">
            {caption && <p className="text-[13.5px] leading-relaxed text-foreground">{caption}</p>}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge showDot={false} tone="neutral">
                {LOOK_CATEGORY_LABEL[category]}
              </Badge>
              <Badge showDot={false} tone={LOOK_DISCOVERY_STATUS_TONE[discoveryStatus]}>
                {LOOK_DISCOVERY_STATUS_LABEL[discoveryStatus]}
              </Badge>
            </div>

            {canModerateDiscovery && (
              <div className="mt-3 flex flex-wrap gap-2">
                {discoveryStatus !== "ELIGIBLE" && (
                  <Button variant="outline" onClick={() => onChangeDiscovery("ELIGIBLE")}>
                    Show in Explore
                  </Button>
                )}
                {discoveryStatus !== "SUPPRESSED" && (
                  <Button variant="outline" onClick={() => onChangeDiscovery("SUPPRESSED")}>
                    Hide from Explore
                  </Button>
                )}
              </div>
            )}

            <Button
              variant="outline"
              onClick={onDeletePost}
              className="mt-3 border-destructive text-destructive hover:bg-destructive hover:text-white"
            >
              Delete drop
            </Button>

            <PostCommentsPanel
              lookId={id}
              onDeleteComment={onDeleteComment}
              deletingCommentId={deletingCommentId}
            />
          </div>
        </div>
      </div>
    </Modal>
  );
};
