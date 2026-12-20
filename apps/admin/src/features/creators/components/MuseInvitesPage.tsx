import { Avatar, Badge, Button, ConfirmModal, FormBanner, Skeleton } from "@outfiqe/design-system";
import { formatDate } from "@outfiqe/utils";
import { useState } from "react";

import { BackLink } from "@/components/BackLink";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { getErrorMessage } from "@/lib/errorMessages";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { useInfiniteMuseInvites } from "../api/museInvitesApi";
import {
  MUSE_INVITE_STATUSES,
  type MuseInvite,
  type MuseInviteStatusValue,
} from "../api/museInvitesSchemas";
import { NOTHING, SKELETON_ROW_COUNT } from "../constants/museApplication.constants";
import {
  DEFAULT_INVITE_STATUS,
  MUSE_INVITE_EMPTY_MESSAGE,
  MUSE_INVITE_STATUS_LABEL,
  MUSE_INVITE_STATUS_QUERY_KEY,
  MUSE_INVITE_STATUS_TONE,
} from "../constants/museInvite.constants";
import { useRevokeMuseInvite } from "../hooks/useMuseInvites";
import { InviteToApplyModal } from "./InviteToApplyModal";

const INVITE_STATUS_FILTER = oneOfFilter<MuseInviteStatusValue>(
  MUSE_INVITE_STATUSES,
  DEFAULT_INVITE_STATUS,
);
const ROW_CLASS =
  "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4";

const toInviteTimelineLabel = ({ status, createdAt, expiresAt, usedAt, revokedAt }: MuseInvite) => {
  if (status === "USED" && usedAt) return `Used ${formatDate(usedAt)}`;
  if (status === "REVOKED" && revokedAt) return `Revoked ${formatDate(revokedAt)}`;
  if (status === "EXPIRED") return `Expired ${formatDate(expiresAt)}`;
  return `Sent ${formatDate(createdAt)} · expires ${formatDate(expiresAt)}`;
};

const InviteRow = ({
  invite,
  canRevoke,
  onRevoke,
}: {
  invite: MuseInvite;
  canRevoke: boolean;
  onRevoke: (invite: MuseInvite) => void;
}) => {
  const { invitee, invitedBy, status, note } = invite;

  return (
    <li className={ROW_CLASS}>
      <div className="flex items-center gap-3">
        <Avatar name={invitee.name} imageUrl={invitee.avatarUrl} />
        <div>
          <p className="font-medium text-foreground">{invitee.name}</p>
          <p className="text-sm text-muted-foreground">
            @{invitee.handle} · invited by {invitedBy.name}
          </p>
          {note && <p className="mt-1 text-sm text-muted-foreground">Note: {note}</p>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={MUSE_INVITE_STATUS_TONE[status]} showDot={false}>
          {MUSE_INVITE_STATUS_LABEL[status]}
        </Badge>
        <span className="text-xs text-muted-foreground">{toInviteTimelineLabel(invite)}</span>
        {canRevoke && status === "ACTIVE" && (
          <Button size="sm" variant="outline" onClick={() => onRevoke(invite)}>
            Revoke
          </Button>
        )}
      </div>
    </li>
  );
};

export const MuseInvitesPage = () => {
  const { canUse } = usePlatformPermissions();
  const canManage = canUse(PLATFORM_MANAGE_PERMISSION.CREATORS);
  const [status, setStatus] = useSearchFilter(MUSE_INVITE_STATUS_QUERY_KEY, INVITE_STATUS_FILTER);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteToRevoke, setInviteToRevoke] = useState<MuseInvite | null>(null);
  const revokeInvite = useRevokeMuseInvite();

  const {
    data: invitesQuery,
    isLoading,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteMuseInvites(status);
  const invites = invitesQuery?.pages.flatMap((page) => page.invites) ?? [];
  const isEmpty = !isLoading && !error && invites.length === NOTHING;

  const confirmRevoke = () => {
    if (!inviteToRevoke) return;
    revokeInvite.mutate(inviteToRevoke.id, { onSettled: () => setInviteToRevoke(null) });
  };

  return (
    <div className="space-y-5">
      <BackLink to="/creators">All applications</BackLink>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Invitations to apply</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Invite a member to apply as a muse before they meet the audience requirements.
          </p>
        </div>
        {canManage && <Button onClick={() => setIsInviteModalOpen(true)}>Invite to apply</Button>}
      </div>

      <div role="tablist" aria-label="Invitation status" className="flex flex-wrap gap-2">
        {MUSE_INVITE_STATUSES.map((statusValue) => (
          <button
            key={statusValue}
            type="button"
            role="tab"
            aria-selected={status === statusValue}
            onClick={() => setStatus(statusValue)}
            className={`cursor-pointer rounded-full px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
              status === statusValue
                ? "bg-foreground text-background"
                : "border border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {MUSE_INVITE_STATUS_LABEL[statusValue]}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {isLoading &&
          Array.from({ length: SKELETON_ROW_COUNT }, (_unused, rowIndex) => (
            <div key={rowIndex} className={ROW_CLASS} aria-hidden>
              <Skeleton className="h-10 w-56" />
              <Skeleton className="h-6 w-28 rounded-full" />
            </div>
          ))}
        {error && (
          <FormBanner>
            <p>{getErrorMessage(error)}</p>
            <Button size="sm" variant="outline" className="mt-2" onClick={() => void refetch()}>
              Try again
            </Button>
          </FormBanner>
        )}
        {isEmpty && (
          <p className="text-sm text-muted-foreground">{MUSE_INVITE_EMPTY_MESSAGE[status]}</p>
        )}

        <ul className="space-y-3">
          {invites.map((invite) => (
            <InviteRow
              key={invite.id}
              invite={invite}
              canRevoke={canManage}
              onRevoke={setInviteToRevoke}
            />
          ))}
        </ul>

        {hasNextPage && (
          <Button
            variant="outline"
            onClick={() => void fetchNextPage()}
            isLoading={isFetchingNextPage}
            className="mx-auto"
          >
            Load more
          </Button>
        )}
      </div>

      {isInviteModalOpen && <InviteToApplyModal onClose={() => setIsInviteModalOpen(false)} />}
      <ConfirmModal
        open={inviteToRevoke !== null}
        title="Revoke this invitation"
        description={
          inviteToRevoke
            ? `@${inviteToRevoke.invitee.handle} will no longer be able to apply through this invitation.`
            : undefined
        }
        confirmLabel="Revoke invitation"
        destructive
        isPending={revokeInvite.isPending}
        onConfirm={confirmRevoke}
        onCancel={() => setInviteToRevoke(null)}
      />
    </div>
  );
};
