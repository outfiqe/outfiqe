import { RecordList, RecordRow, RecordToolbar, StatusBadge } from "@outfiqe/components";
import { Button, ConfirmModal } from "@outfiqe/design-system";
import { formatDate } from "@outfiqe/utils";

import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { useRecordSearch } from "@/lib/useRecordSearch";

import type { AccountStatusValue } from "../api/usersSchemas";
import { ACCOUNT_STATUS_DESCRIPTION } from "../constants/accountStatus.constants";
import { useAccountModeration } from "../hooks/useAccountModeration";
import { useInfiniteUsers } from "../hooks/useInfiniteUsers";
import { isPostingRestricted } from "../utils/postingRestriction.utils";
import { BanAccountModal } from "./BanAccountModal";
import { SuspendAccountModal } from "./SuspendAccountModal";

const MODERATABLE_STATUSES: AccountStatusValue[] = ["ACTIVE", "SUSPENDED", "BANNED"];

const formatExpiry = (expiresAt: string | null): string =>
  expiresAt ? `until ${formatDate(expiresAt)}` : "indefinitely";

export const UsersPage = () => {
  const { canUse } = usePlatformPermissions();
  const canModerateAccounts = canUse(PLATFORM_MANAGE_PERMISSION.SUSPENSIONS);
  const { searchText, setSearchText, searchTerm } = useRecordSearch();

  const {
    data: usersQuery,
    isLoading,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteUsers(searchTerm);
  const users = usersQuery?.pages.flatMap((page) => page.items) ?? [];
  const {
    suspendTargetId,
    setSuspendTargetId,
    banTargetId,
    setBanTargetId,
    suspend,
    ban,
    unsuspend,
    unban,
    liftRestrictionTargetId,
    setLiftRestrictionTargetId,
    clearPostingRestriction,
    actionErrorFor,
    anyActionPending,
  } = useAccountModeration();

  const suspendTarget = users.find((user) => user.id === suspendTargetId);
  const banTarget = users.find((user) => user.id === banTargetId);
  const liftRestrictionTarget = users.find((user) => user.id === liftRestrictionTargetId);

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-foreground">Users</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Search for an account to suspend, ban, or restore it.
      </p>

      <RecordToolbar
        search={{
          value: searchText,
          onValueChange: setSearchText,
          label: "Search accounts",
          placeholder: "Search by name, username, or email…",
        }}
      />

      <RecordList
        label="Accounts"
        noun={{ singular: "account", plural: "accounts" }}
        records={users}
        renderRecord={(user) => {
          const { id, name, handle, email, role, accountStatus, suspensionReason } = user;
          const { suspensionExpiresAt, postingRestrictedUntil } = user;
          const actionError = actionErrorFor(id);
          const isRestricted = isPostingRestricted(postingRestrictedUntil);
          const isSuspendedOrBanned = accountStatus === "SUSPENDED" || accountStatus === "BANNED";
          const hasActions =
            canModerateAccounts &&
            role !== "ADMIN" &&
            (isRestricted || MODERATABLE_STATUSES.includes(accountStatus));
          const isUnsuspendingThis = unsuspend.isPending && unsuspend.variables === id;
          const isUnbanningThis = unban.isPending && unban.variables === id;

          return (
            <RecordRow
              title={name}
              details={
                <>
                  <span className="block">
                    @{handle} &middot; {email} &middot; {role.toLowerCase()}
                  </span>
                  {isSuspendedOrBanned && suspensionReason && (
                    <span className="block text-foreground">
                      {suspensionReason}
                      <span className="text-muted-foreground">
                        {" "}
                        — {accountStatus === "BANNED" ? "banned" : "suspended"}{" "}
                        {formatExpiry(suspensionExpiresAt)}
                      </span>
                    </span>
                  )}
                  {isRestricted && (
                    <span className="block text-foreground">
                      Posting restricted until {formatDate(postingRestrictedUntil)}
                    </span>
                  )}
                </>
              }
              trailing={<StatusBadge {...ACCOUNT_STATUS_DESCRIPTION[accountStatus]} />}
              actions={
                hasActions && (
                  <>
                    {isRestricted && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setLiftRestrictionTargetId(id)}
                        disabled={anyActionPending}
                      >
                        Lift posting restriction
                      </Button>
                    )}
                    {accountStatus === "ACTIVE" && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSuspendTargetId(id)}
                          disabled={anyActionPending}
                        >
                          Suspend
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setBanTargetId(id)}
                          disabled={anyActionPending}
                        >
                          Ban
                        </Button>
                      </>
                    )}
                    {accountStatus === "SUSPENDED" && (
                      <>
                        <Button
                          size="sm"
                          onClick={() => unsuspend.mutate(id)}
                          disabled={anyActionPending}
                          isLoading={isUnsuspendingThis}
                        >
                          {isUnsuspendingThis ? "Unsuspending…" : "Unsuspend"}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setBanTargetId(id)}
                          disabled={anyActionPending}
                        >
                          Ban
                        </Button>
                      </>
                    )}
                    {accountStatus === "BANNED" && (
                      <Button
                        size="sm"
                        onClick={() => unban.mutate(id)}
                        disabled={anyActionPending}
                        isLoading={isUnbanningThis}
                      >
                        {isUnbanningThis ? "Lifting ban…" : "Lift ban"}
                      </Button>
                    )}
                  </>
                )
              }
              footer={actionError && <p className="text-destructive">{actionError}</p>}
            />
          );
        }}
        emptyMessage={
          searchTerm ? `No accounts match “${searchTerm}”.` : "Start typing to find an account."
        }
        isLoading={isLoading}
        errorMessage={error ? "Couldn't load users." : null}
        onRetry={() => void refetch()}
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
      />

      <SuspendAccountModal
        open={suspendTargetId !== null}
        targetName={suspendTarget?.name ?? "this account"}
        isPending={suspend.isPending}
        onConfirm={({ reason, durationHours }) => {
          if (suspendTargetId) suspend.mutate({ userId: suspendTargetId, reason, durationHours });
        }}
        onCancel={() => setSuspendTargetId(null)}
      />

      <ConfirmModal
        open={liftRestrictionTargetId !== null}
        title="Lift posting restriction"
        description={`${liftRestrictionTarget?.name ?? "This account"} will be able to post drops again straight away.`}
        confirmLabel="Lift restriction"
        pendingLabel="Lifting�"
        isPending={clearPostingRestriction.isPending}
        onConfirm={() => {
          if (liftRestrictionTargetId) clearPostingRestriction.mutate(liftRestrictionTargetId);
        }}
        onCancel={() => setLiftRestrictionTargetId(null)}
      />

      <BanAccountModal
        open={banTargetId !== null}
        targetName={banTarget?.name ?? "this account"}
        isPending={ban.isPending}
        onConfirm={(reason) => {
          if (banTargetId) ban.mutate({ userId: banTargetId, reason });
        }}
        onCancel={() => setBanTargetId(null)}
      />
    </div>
  );
};
