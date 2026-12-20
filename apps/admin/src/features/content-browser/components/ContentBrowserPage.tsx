import { Button, ConfirmModal, Input, Select, Skeleton, toast } from "@outfiqe/design-system";
import { useApiMutation, useDebouncedValue } from "@outfiqe/hooks";
import { useState } from "react";

import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { getErrorMessage } from "@/lib/errorMessages";
import {
  LOOK_DISCOVERY_STATUS_LABEL,
  LOOK_DISCOVERY_STATUS_VALUES,
} from "@/lib/lookDiscovery.constants";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";

import { contentBrowserApi } from "../api/contentBrowserApi";
import {
  type AdminLook,
  lookDiscoveryStatusSchema,
  type LookDiscoveryStatusValue,
} from "../api/contentBrowserSchemas";
import { useInfiniteAdminLooks } from "../hooks/useInfiniteAdminLooks";
import { PostDetailModal, type StaffSettableDiscoveryStatus } from "./PostDetailModal";
import { PostGridCard } from "./PostGridCard";

const SEARCH_DEBOUNCE_MS = 300;

const ALL_DISCOVERY_STATUSES = "ALL";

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
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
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
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteAdminLooks(debouncedQuery.trim(), discoveryFilter);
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

      <div className="mt-5 flex flex-wrap gap-3">
        <Input
          className="max-w-sm"
          placeholder="Search by caption or muse…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Select
          aria-label="Filter by Explore visibility"
          className="w-56"
          value={discoveryFilter ?? ALL_DISCOVERY_STATUSES}
          onChange={(event) => {
            const parsedStatus = lookDiscoveryStatusSchema.safeParse(event.target.value);
            setDiscoveryFilter(parsedStatus.success ? parsedStatus.data : undefined);
          }}
        >
          <option value={ALL_DISCOVERY_STATUSES}>All visibility</option>
          {LOOK_DISCOVERY_STATUS_VALUES.map((status) => (
            <option key={status} value={status}>
              {LOOK_DISCOVERY_STATUS_LABEL[status]}
            </option>
          ))}
        </Select>
      </div>

      <div className="mt-6">
        {isLoading && (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: 10 }).map((_, index) => (
              <div key={index} aria-hidden>
                <Skeleton className="aspect-[4/5] w-full rounded-2xl" />
                <Skeleton className="mt-2 h-4 w-24" />
                <div className="min-h-[2.25rem]">
                  <Skeleton className="mt-1 h-3.5 w-full" />
                </div>
              </div>
            ))}
          </div>
        )}
        {error && <p className="text-sm text-destructive">Couldn&apos;t load drops.</p>}
        {!isLoading && !error && looks.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {debouncedQuery.trim()
              ? `No drops match "${debouncedQuery.trim()}".`
              : discoveryFilter
                ? "No drops with this visibility."
                : "No drops yet."}
          </p>
        )}

        {looks.length > 0 && (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {looks.map((look) => (
              <PostGridCard key={look.id} look={look} onClick={() => setDetailPostId(look.id)} />
            ))}
          </div>
        )}

        {hasNextPage && (
          <Button
            variant="outline"
            onClick={() => void fetchNextPage()}
            isLoading={isFetchingNextPage}
            className="mx-auto mt-6"
          >
            Load more
          </Button>
        )}
      </div>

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
        pendingLabel="Saving�"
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
