import { RecordRow, StatusBadge, type StatusDescription } from "@outfiqe/components";
import { Button, Checkbox, ConfirmModal, FormBanner, Modal, Select } from "@outfiqe/design-system";

import { LoadedRecordList } from "@/components/LoadedRecordList";
import { getErrorMessage } from "@/lib/errorMessages";

import {
  membershipStatusSchema,
  type MembershipStatusValue,
  type MembershipSummary,
} from "../api/crmSchemas";
import { OWNER_ONLY_REASON } from "../constants/blockedReasons";
import { type MemberActionsOptions, useMemberActions } from "../hooks/useMemberActions";

const MEMBERSHIP_STATUS_DESCRIPTION: Record<MembershipStatusValue, StatusDescription> = {
  ACTIVE: { label: "Active", tone: "positive" },
  DEACTIVATED: { label: "Deactivated", tone: "negative" },
};

const MEMBER_STATUS_FILTER = {
  label: "Filter by access",
  options: membershipStatusSchema.options.map((value) => ({
    value,
    label: MEMBERSHIP_STATUS_DESCRIPTION[value].label,
  })),
  statusOf: ({ status }: MembershipSummary) => status,
};

const MEMBERS_COPY = {
  heading: "Members",
  noun: { singular: "member", plural: "members" },
  empty: "No CRM members yet.",
  ownerBadge: "SUPERADMIN",
} as const;

const BRAND_STAFF_COPY = {
  heading: "Staff",
  noun: { singular: "staff member", plural: "staff members" },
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
    refetch,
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

  const renderActions = (member: MembershipSummary) =>
    isBrandWorkspace && member.isSuperAdmin ? null : isReadOnly ? (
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
    );

  const renderRow = (member: MembershipSummary) => (
    <RecordRow
      title={member.userName}
      details={
        <>
          <span className="block break-all">{member.userEmail}</span>
          {isViewersOwnRow(member) && !(isBrandWorkspace && member.isSuperAdmin) && (
            <span className="block">
              You can&apos;t change your own role or access — ask another admin.
            </span>
          )}
        </>
      }
      trailing={
        <>
          {member.isSuperAdmin && <StatusBadge label={copy.ownerBadge} tone="positive" />}
          <StatusBadge {...MEMBERSHIP_STATUS_DESCRIPTION[member.status]} />
        </>
      }
      actions={renderActions(member)}
    />
  );

  return (
    <div>
      <h2 className="font-display text-lg font-bold text-foreground">{copy.heading}</h2>

      <div className="mt-3">
        <LoadedRecordList
          label={copy.heading}
          noun={copy.noun}
          records={members ?? []}
          searchPlaceholder="Search by name, email or role"
          searchableTextsOf={({ userName, userEmail, roleName }) => [userName, userEmail, roleName]}
          statusFilter={MEMBER_STATUS_FILTER}
          isLoading={isLoading}
          errorMessage={error ? getErrorMessage(error) : null}
          onRetry={() => void refetch()}
          emptyMessage={copy.empty}
          renderRecord={renderRow}
        />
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
