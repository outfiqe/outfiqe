import {
  RecordFilterChips,
  RecordList,
  RecordRow,
  RecordToolbar,
  StatusBadge,
} from "@outfiqe/components";
import { Avatar, Button, ConfirmModal } from "@outfiqe/design-system";
import { formatDate } from "@outfiqe/utils";
import { useState } from "react";

import { BackLink } from "@/components/BackLink";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { getErrorMessage } from "@/lib/errorMessages";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { useRecordSearch } from "@/lib/useRecordSearch";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { useInfiniteMuseInvites, useMuseInviteCounts } from "../api/museInvitesApi";
import {
  MUSE_INVITE_STATUSES,
  type MuseInvite,
  type MuseInviteStatusValue,
} from "../api/museInvitesSchemas";
import {
  DEFAULT_INVITE_STATUS,
  MUSE_INVITE_EMPTY_MESSAGE,
  MUSE_INVITE_STATUS_DESCRIPTION,
  MUSE_INVITE_STATUS_QUERY_KEY,
} from "../constants/museInvite.constants";
import { useRevokeMuseInvite } from "../hooks/useMuseInvites";
import { InviteToApplyModal } from "./InviteToApplyModal";

const INVITE_STATUS_FILTER = oneOfFilter<MuseInviteStatusValue>(
  MUSE_INVITE_STATUSES,
  DEFAULT_INVITE_STATUS,
);
const INVITATION_NOUN = { singular: "invitation", plural: "invitations" };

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
    <RecordRow
      media={<Avatar name={invitee.name} imageUrl={invitee.avatarUrl} />}
      title={invitee.name}
      details={
        <>
          <span className="block">
            @{invitee.handle} · invited by {invitedBy.name}
          </span>
          {note && <span className="block">Note: {note}</span>}
        </>
      }
      trailing={
        <>
          <StatusBadge {...MUSE_INVITE_STATUS_DESCRIPTION[status]} />
          <span className="text-xs text-muted-foreground">{toInviteTimelineLabel(invite)}</span>
        </>
      }
      actions={
        canRevoke &&
        status === "ACTIVE" && (
          <Button size="sm" variant="outline" onClick={() => onRevoke(invite)}>
            Revoke
          </Button>
        )
      }
    />
  );
};

export const MuseInvitesPage = () => {
  const { canUse } = usePlatformPermissions();
  const canManage = canUse(PLATFORM_MANAGE_PERMISSION.CREATORS);
  const [status, setStatus] = useSearchFilter(MUSE_INVITE_STATUS_QUERY_KEY, INVITE_STATUS_FILTER);
  const { searchText, setSearchText, searchTerm } = useRecordSearch();
  const { data: statusCounts } = useMuseInviteCounts(searchTerm);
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
  } = useInfiniteMuseInvites(status, searchTerm);
  const invites = invitesQuery?.pages.flatMap((page) => page.invites) ?? [];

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

      <RecordToolbar
        search={{
          value: searchText,
          onValueChange: setSearchText,
          label: "Search invitations",
          placeholder: "Search by name or username",
        }}
      >
        <RecordFilterChips
          label="Invitation status"
          options={MUSE_INVITE_STATUSES.map((value) => ({
            value,
            label: MUSE_INVITE_STATUS_DESCRIPTION[value].label,
            count: statusCounts?.[value],
          }))}
          value={status}
          onChange={setStatus}
        />
      </RecordToolbar>

      <RecordList
        label="Invitations"
        noun={INVITATION_NOUN}
        records={invites}
        isLoading={isLoading}
        errorMessage={error ? getErrorMessage(error) : null}
        onRetry={() => void refetch()}
        emptyMessage={
          searchTerm ? `No invitations match "${searchTerm}".` : MUSE_INVITE_EMPTY_MESSAGE[status]
        }
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
        renderRecord={(invite) => (
          <InviteRow invite={invite} canRevoke={canManage} onRevoke={setInviteToRevoke} />
        )}
      />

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
