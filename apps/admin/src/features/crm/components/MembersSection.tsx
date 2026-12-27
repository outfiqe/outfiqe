import {
  Badge,
  Button,
  Checkbox,
  ConfirmModal,
  FormBanner,
  Modal,
  Select,
} from "@outfiqe/design-system";

import { CardRowSkeleton } from "@/components/CardRowSkeleton";
import { getErrorMessage } from "@/lib/errorMessages";
import { DEFAULT_SKELETON_ROW_COUNT } from "@/lib/skeletons";

import type { MembershipStatusValue, MembershipSummary } from "../api/crmSchemas";
import { OWNER_ONLY_REASON } from "../constants/blockedReasons";
import { type MemberActionsOptions, useMemberActions } from "../hooks/useMemberActions";

const STATUS_TONE: Record<MembershipStatusValue, "neutral" | "positive" | "negative"> = {
  ACTIVE: "positive",
  DEACTIVATED: "negative",
};

const MEMBERS_COPY = {
  heading: "Members",
  empty: "No CRM members yet.",
  ownerBadge: "SUPERADMIN",
} as const;

const BRAND_STAFF_COPY = {
  heading: "Staff",
  empty: "No staff yet. Invite someone to give them access to your brand.",
  ownerBadge: "Owner",
} as const;

export const MembersSection = (memberActionsOptions: MemberActionsOptions) => {
  const { isBrandWorkspace = false, viewerIsSuperAdmin } = memberActionsOptions;
  const copy = isBrandWorkspace ? BRAND_STAFF_COPY : MEMBERS_COPY;
  const isReadOnly = isBrandWorkspace && !viewerIsSuperAdmin;
  const {
    members,
    isLoading,
    error,
    transferTarget,
    setTransferTarget,
    transferError,
    removeSenderMembership,
    setRemoveSenderMembership,
    pendingRoleChange,
    setPendingRoleChange,
    pendingRoleName,
    changeRole,
    toggleStatus,
    transferOwnership,
    isActing,
    isViewersOwnRow,
    requestRoleChange,
    assignableRolesFor,
    canTransferOwnershipTo,
    openTransferConfirm,
  } = useMemberActions(memberActionsOptions);

  const renderRow = (member: MembershipSummary) => (
    <div
      key={member.id}
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4"
    >
      <div className="max-sm:min-w-0">
        <div className="flex items-center gap-2 max-sm:flex-wrap">
          <h3 className="font-display text-base font-bold text-foreground">{member.userName}</h3>
          {member.isSuperAdmin && (
            <Badge tone="positive" showDot={false}>
              {copy.ownerBadge}
            </Badge>
          )}
          <Badge tone={STATUS_TONE[member.status]} showDot={false}>
            {member.status}
          </Badge>
        </div>
        <p className="mt-1 break-all text-sm text-muted-foreground">{member.userEmail}</p>
        {isViewersOwnRow(member) && !(isBrandWorkspace && member.isSuperAdmin) && (
          <p className="mt-1 text-xs text-muted-foreground">
            You can&apos;t change your own role or access — ask another admin.
          </p>
        )}
      </div>

      {isBrandWorkspace && member.isSuperAdmin ? null : isReadOnly ? (
        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label={`Role for ${member.userName}`}
            value={member.roleId}
            disabled
            className="w-40"
          >
            <option value={member.roleId}>{member.roleName}</option>
          </Select>
          <Button variant="outline" size="sm" disabledReason={OWNER_ONLY_REASON}>
            {member.status === "ACTIVE" ? "Deactivate" : "Reactivate"}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={member.roleId}
            disabled={member.isSuperAdmin || isViewersOwnRow(member) || isActing}
            onChange={(e) => requestRoleChange(member, e.target.value)}
            className="w-40"
          >
            {assignableRolesFor(member).map((role) => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </Select>
          <Button
            variant="outline"
            size="sm"
            disabled={member.isSuperAdmin || isViewersOwnRow(member) || isActing}
            onClick={() =>
              toggleStatus.mutate({
                membershipId: member.id,
                status: member.status === "ACTIVE" ? "DEACTIVATED" : "ACTIVE",
              })
            }
          >
            {member.status === "ACTIVE" ? "Deactivate" : "Reactivate"}
          </Button>
          {canTransferOwnershipTo(member) && (
            <Button variant="outline" size="sm" onClick={() => openTransferConfirm(member)}>
              Transfer ownership
            </Button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div>
      <h2 className="font-display text-lg font-bold text-foreground">{copy.heading}</h2>

      <div className="mt-3 space-y-3">
        {isLoading &&
          Array.from({ length: DEFAULT_SKELETON_ROW_COUNT }).map((_, index) => (
            <CardRowSkeleton
              key={index}
              textLineCount={1}
              hasSelectAction
              actions={[{ label: "Deactivate", size: "sm" }]}
            />
          ))}
        {error && <p className="text-sm text-destructive">{getErrorMessage(error)}</p>}
        {!isLoading && !error && members?.length === 0 && (
          <p className="text-sm text-muted-foreground">{copy.empty}</p>
        )}

        {members?.map(renderRow)}
      </div>

      {transferTarget && (
        <Modal
          open
          onClose={() => setTransferTarget(null)}
          title="Transfer ownership"
          footer={
            <div className="space-y-3">
              {transferError && <FormBanner>{transferError}</FormBanner>}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setTransferTarget(null)}
                  disabled={transferOwnership.isPending}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={() => transferOwnership.mutate(transferTarget.id)}
                  isLoading={transferOwnership.isPending}
                >
                  Transfer ownership
                </Button>
              </div>
            </div>
          }
        >
          <p className="text-sm text-muted-foreground">
            Transfer ownership to <strong>{transferTarget.userName}</strong>? They&apos;ll need to
            accept before this takes effect.
          </p>
          <label className="mt-4 flex items-center gap-2 text-sm text-foreground">
            <Checkbox
              checked={removeSenderMembership}
              onChange={(e) => setRemoveSenderMembership(e.target.checked)}
            />
            Remove my own access after this transfer
          </label>
        </Modal>
      )}

      {pendingRoleChange && (
        <ConfirmModal
          open
          title="Change member role"
          description={`Change ${pendingRoleChange.member.userName}'s role to ${pendingRoleName}? This takes effect right away and changes what they can access.`}
          confirmLabel="Change role"
          pendingLabel="Saving…"
          isPending={changeRole.isPending}
          onConfirm={() =>
            changeRole.mutate({
              membershipId: pendingRoleChange.member.id,
              roleId: pendingRoleChange.nextRoleId,
            })
          }
          onCancel={() => setPendingRoleChange(null)}
        />
      )}
    </div>
  );
};
