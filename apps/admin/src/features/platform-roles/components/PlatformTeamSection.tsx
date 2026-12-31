import { RecordRow, StatusBadge, type StatusDescription } from "@outfiqe/components";
import { Button, ConfirmModal, Select, toast } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { LoadedRecordList } from "@/components/LoadedRecordList";
import { useAuth } from "@/features/auth/components/AuthContext";
import { getErrorMessage } from "@/lib/errorMessages";

import { platformRolesApi } from "../api/platformRolesApi";
import {
  platformMembershipStatusSchema,
  type PlatformMembershipStatusValue,
  type PlatformRole,
  type PlatformTeamMember,
} from "../api/platformRolesSchemas";

const TEAM_QUERY_KEY = ["platform-team"];
const ROLES_QUERY_KEY = ["platform-roles"];

type PendingRoleChange = { member: PlatformTeamMember; nextRoleId: string };

const MEMBERSHIP_STATUS_DESCRIPTION: Record<PlatformMembershipStatusValue, StatusDescription> = {
  ACTIVE: { label: "Active", tone: "positive" },
  DEACTIVATED: { label: "Deactivated", tone: "negative" },
};
const TEAM_STATUS_FILTER = {
  label: "Filter by access",
  options: platformMembershipStatusSchema.options.map((value) => ({
    value,
    label: MEMBERSHIP_STATUS_DESCRIPTION[value].label,
  })),
  statusOf: ({ status }: PlatformTeamMember) => status,
};
const TEAM_MEMBER_NOUN = { singular: "team member", plural: "team members" };

export const PlatformTeamSection = () => {
  const { state: authState } = useAuth();
  const viewerUserId = authState.status === "signed-in" ? authState.user.id : null;
  const [pendingRoleChange, setPendingRoleChange] = useState<PendingRoleChange | null>(null);

  const {
    data: members,
    isLoading,
    error,
    refetch,
  } = useQuery({ queryKey: TEAM_QUERY_KEY, queryFn: platformRolesApi.listTeam });
  const { data: roles } = useQuery({
    queryKey: ROLES_QUERY_KEY,
    queryFn: platformRolesApi.listRoles,
  });

  const changeRole = useApiMutation({
    successMessage: "Team member's role updated.",
    mutationFn: ({ membershipId, roleId }: { membershipId: string; roleId: string }) =>
      platformRolesApi.updateTeamMember(membershipId, { roleId }),
    invalidateKeys: [TEAM_QUERY_KEY],
    onSuccess: () => setPendingRoleChange(null),
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  const toggleStatus = useApiMutation({
    successMessage: (_updated, { status }) =>
      status === "ACTIVE" ? "Team member reactivated." : "Team member deactivated.",
    mutationFn: ({
      membershipId,
      status,
    }: {
      membershipId: string;
      status: PlatformMembershipStatusValue;
    }) => platformRolesApi.updateTeamMember(membershipId, { status }),
    invalidateKeys: [TEAM_QUERY_KEY],
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  const isActing = changeRole.isPending || toggleStatus.isPending;

  const isViewersOwnRow = (member: PlatformTeamMember) =>
    viewerUserId !== null && member.userId === viewerUserId;

  const requestRoleChange = (member: PlatformTeamMember, nextRoleId: string) => {
    if (nextRoleId === member.roleId) return;
    setPendingRoleChange({ member, nextRoleId });
  };

  const pendingRoleName =
    (roles ?? []).find((role: PlatformRole) => role.id === pendingRoleChange?.nextRoleId)?.name ??
    "the selected role";

  return (
    <div>
      <h2 className="font-display text-lg font-bold text-foreground">Platform team</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Every active platform staff member and the role they hold.
      </p>

      <div className="mt-3">
        <LoadedRecordList
          label="Platform team"
          noun={TEAM_MEMBER_NOUN}
          records={members ?? []}
          searchPlaceholder="Search by name, email or role"
          searchableTextsOf={({ userName, userEmail, roleName }) => [userName, userEmail, roleName]}
          statusFilter={TEAM_STATUS_FILTER}
          isLoading={isLoading}
          errorMessage={error ? getErrorMessage(error) : null}
          onRetry={() => void refetch()}
          emptyMessage="No platform staff yet."
          renderRecord={(member) => (
            <RecordRow
              title={member.userName}
              details={
                <>
                  <span className="block break-all">{member.userEmail}</span>
                  {isViewersOwnRow(member) && (
                    <span className="block">
                      You can&apos;t change your own role or access — ask another co-founder.
                    </span>
                  )}
                </>
              }
              trailing={
                <>
                  {member.isSuperAdmin && <StatusBadge label="SUPERADMIN" tone="positive" />}
                  <StatusBadge {...MEMBERSHIP_STATUS_DESCRIPTION[member.status]} />
                </>
              }
              actions={
                <>
                  <Select
                    aria-label={`Role for ${member.userName}`}
                    value={member.roleId}
                    disabled={member.isSuperAdmin || isViewersOwnRow(member) || isActing}
                    onChange={(e) => requestRoleChange(member, e.target.value)}
                    className="w-40"
                  >
                    {(roles ?? []).map((role: PlatformRole) => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                      </option>
                    ))}
                  </Select>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={member.isSuperAdmin || isViewersOwnRow(member) || isActing}
                    isLoading={
                      toggleStatus.isPending && toggleStatus.variables?.membershipId === member.id
                    }
                    onClick={() =>
                      toggleStatus.mutate({
                        membershipId: member.id,
                        status: member.status === "ACTIVE" ? "DEACTIVATED" : "ACTIVE",
                      })
                    }
                  >
                    {member.status === "ACTIVE" ? "Deactivate" : "Reactivate"}
                  </Button>
                </>
              }
            />
          )}
        />
      </div>

      {pendingRoleChange && (
        <ConfirmModal
          open
          title="Change platform role"
          description={`Change ${pendingRoleChange.member.userName}'s platform role to ${pendingRoleName}? This takes effect right away and changes what they can access.`}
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
