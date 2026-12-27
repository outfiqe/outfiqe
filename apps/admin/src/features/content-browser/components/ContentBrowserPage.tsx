import { RecordFilterChips, RecordList, RecordToolbar } from "@outfiqe/components";
import { ConfirmModal, Skeleton, toast } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { useState } from "react";

import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { getErrorMessage } from "@/lib/errorMessages";
import {
  LOOK_DISCOVERY_STATUS_LABEL,
  LOOK_DISCOVERY_STATUS_VALUES,
} from "@/lib/lookDiscovery.constants";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { useRecordSearch } from "@/lib/useRecordSearch";

import { contentBrowserApi } from "../api/contentBrowserApi";
import { type AdminLook, type LookDiscoveryStatusValue } from "../api/contentBrowserSchemas";
import { useInfiniteAdminLooks } from "../hooks/useInfiniteAdminLooks";
import { PostDetailModal, type StaffSettableDiscoveryStatus } from "./PostDetailModal";
import { PostGridCard } from "./PostGridCard";

const ALL_DISCOVERY_STATUSES = "ALL";
const DISCOVERY_FILTER_OPTIONS: {
  value: LookDiscoveryStatusValue | typeof ALL_DISCOVERY_STATUSES;
  label: string;
}[] = [
  { value: ALL_DISCOVERY_STATUSES, label: "All" },
  ...LOOK_DISCOVERY_STATUS_VALUES.map((status) => ({
    value: status,
    label: LOOK_DISCOVERY_STATUS_LABEL[status],
  })),
];
const DROP_NOUN = { singular: "drop", plural: "drops" };
const SKELETON_CARD_COUNT = 10;
const GRID_CLASS_NAME = "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";

type DiscoveryChangeTarget = {
  look: AdminLook;
  nextStatus: StaffSettableDiscoveryStatus;
};

type DeleteCommentTarget = {
  lookId: string;
  commentId: string;
  preview: string;
};

export const ContentBrowserPage = () => {
  const { searchText, setSearchText, searchTerm } = useRecordSearch();
  const { canUse } = usePlatformPermissions();
  const canModerateDiscovery = canUse(PLATFORM_MANAGE_PERMISSION.CONTENT_MODERATE);
  const [discoveryFilter, setDiscoveryFilter] = useState<LookDiscoveryStatusValue | undefined>();
  const [discoveryChangeTarget, setDiscoveryChangeTarget] = useState<DiscoveryChangeTarget | null>(
    null,
  );
  const [detailPostId, setDetailPostId] = useState<string | null>(null);
  const [deleteLookTarget, setDeleteLookTarget] = useState<AdminLook | null>(null);
  const [deleteCommentTarget, setDeleteCommentTarget] = useState<DeleteCommentTarget | null>(null);

  const {
    data: looksQuery,
    isLoading,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteAdminLooks(searchTerm, discoveryFilter);
  const looks = looksQuery?.pages.flatMap((page) => page.items) ?? [];
  const detailPost = detailPostId ? (looks.find((look) => look.id === detailPostId) ?? null) : null;

  const changeDiscovery = useApiMutation({
    successMessage: (_result, { nextStatus }) =>
      nextStatus === "ELIGIBLE" ? "Drop is shown in Explore." : "Drop is hidden from Explore.",
    mutationFn: ({ look, nextStatus }: DiscoveryChangeTarget) =>
      contentBrowserApi.setDiscoveryStatus(look.id, nextStatus),
    invalidateKeys: [["content-browser", "looks"]],
    onSuccess: () => setDiscoveryChangeTarget(null),
    onError: (mutationError) => {
      setDiscoveryChangeTarget(null);
      toast.error(getErrorMessage(mutationError));
    },
  });

  const deleteLook = useApiMutation({
    successMessage: "Drop deleted.",
    mutationFn: (lookId: string) => contentBrowserApi.deleteLook(lookId),
    invalidateKeys: [["content-browser", "looks"]],
    onSuccess: (_result, lookId) => {
      if (detailPostId === lookId) setDetailPostId(null);
      setDeleteLookTarget(null);
    },
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  const deleteComment = useApiMutation({
    successMessage: "Chime deleted.",
    mutationFn: ({ lookId, commentId }: DeleteCommentTarget) =>
      contentBrowserApi.deleteComment(lookId, commentId),
    invalidateKeys: (_result, { lookId }) => [
      ["content-browser", "comments", lookId],
      ["content-browser", "replies", lookId],
      ["content-browser", "looks"],
    ],
    onSuccess: () => setDeleteCommentTarget(null),
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-foreground">Browse drops</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Search muse drops and chimes directly and take one down without waiting for a report.
      </p>

      <RecordToolbar
        search={{
          value: searchText,
          onValueChange: setSearchText,
          label: "Search drops",
          placeholder: "Search by caption or muse…",
        }}
      >
        <RecordFilterChips
          label="Filter by Explore visibility"
          options={DISCOVERY_FILTER_OPTIONS}
          value={discoveryFilter ?? ALL_DISCOVERY_STATUSES}
          onChange={(chosenStatus) =>
            setDiscoveryFilter(chosenStatus === ALL_DISCOVERY_STATUSES ? undefined : chosenStatus)
          }
        />
      </RecordToolbar>

      <RecordList
        label="Drops"
        noun={DROP_NOUN}
        records={looks}
        isLoading={isLoading}
        loadingPlaceholder={
          <div role="status" aria-label="Loading drops" className={GRID_CLASS_NAME}>
            {Array.from({ length: SKELETON_CARD_COUNT }).map((_, index) => (
              <div key={index} aria-hidden>
                <Skeleton className="aspect-[4/5] w-full rounded-2xl" />
                <Skeleton className="mt-2 h-4 w-24" />
                <div className="min-h-[2.25rem]">
                  <Skeleton className="mt-1 h-3.5 w-full" />
                </div>
              </div>
            ))}
          </div>
        }
        errorMessage={error ? "Couldn't load drops." : null}
        onRetry={() => void refetch()}
        emptyMessage={
          searchTerm
            ? `No drops match "${searchTerm}".`
            : discoveryFilter
              ? "No drops with this visibility."
              : "No drops yet."
        }
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
        renderRecords={(listedLooks) => (
          <div className={GRID_CLASS_NAME}>
            {listedLooks.map((look) => (
              <PostGridCard key={look.id} look={look} onClick={() => setDetailPostId(look.id)} />
            ))}
          </div>
        )}
      />

      {detailPost && (
        <PostDetailModal
          look={detailPost}
          onClose={() => setDetailPostId(null)}
          onDeletePost={() => setDeleteLookTarget(detailPost)}
          canModerateDiscovery={canModerateDiscovery}
          onChangeDiscovery={(nextStatus) =>
            setDiscoveryChangeTarget({ look: detailPost, nextStatus })
          }
          onDeleteComment={(commentId, preview) =>
            setDeleteCommentTarget({ lookId: detailPost.id, commentId, preview })
          }
          deletingCommentId={
            deleteComment.isPending ? (deleteComment.variables?.commentId ?? null) : null
          }
        />
      )}

      <ConfirmModal
        open={discoveryChangeTarget !== null}
        title={
          discoveryChangeTarget?.nextStatus === "SUPPRESSED"
            ? "Hide from Explore"
            : "Show in Explore"
        }
        description={
          discoveryChangeTarget
            ? discoveryChangeTarget.nextStatus === "SUPPRESSED"
              ? `Hide @${discoveryChangeTarget.look.creator.handle}'s drop from Explore and trending? It stays on their profile.`
              : `Show @${discoveryChangeTarget.look.creator.handle}'s drop in Explore and trending?`
            : undefined
        }
        confirmLabel={discoveryChangeTarget?.nextStatus === "SUPPRESSED" ? "Hide" : "Show"}
        pendingLabel="Saving…"
        destructive={discoveryChangeTarget?.nextStatus === "SUPPRESSED"}
        isPending={changeDiscovery.isPending}
        onConfirm={() => {
          if (discoveryChangeTarget) changeDiscovery.mutate(discoveryChangeTarget);
        }}
        onCancel={() => setDiscoveryChangeTarget(null)}
      />

      <ConfirmModal
        open={deleteLookTarget !== null}
        title="Delete drop"
        description={
          deleteLookTarget
            ? `Delete @${deleteLookTarget.creator.handle}'s drop? This can't be undone.`
            : undefined
        }
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        destructive
        isPending={deleteLook.isPending}
        onConfirm={() => {
          if (deleteLookTarget) deleteLook.mutate(deleteLookTarget.id);
        }}
        onCancel={() => setDeleteLookTarget(null)}
      />

      <ConfirmModal
        open={deleteCommentTarget !== null}
        title="Delete chime"
        description={
          deleteCommentTarget
            ? `Delete "${deleteCommentTarget.preview}"? This can't be undone.`
            : undefined
        }
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        destructive
        isPending={deleteComment.isPending}
        onConfirm={() => {
          if (deleteCommentTarget) deleteComment.mutate(deleteCommentTarget);
        }}
        onCancel={() => setDeleteCommentTarget(null)}
      />
    </div>
  );
};
