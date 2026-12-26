import { Badge, Button, ConfirmModal, Input, Skeleton } from "@outfiqe/design-system";
import { useDebouncedValue } from "@outfiqe/hooks";
import { formatDate } from "@outfiqe/utils";
import { useState } from "react";

import { SkeletonBadge, SkeletonButton } from "@/components/SkeletonControls";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";

import type { AccountStatusValue } from "../api/usersSchemas";
import { useAccountModeration } from "../hooks/useAccountModeration";
import { useInfiniteUsers } from "../hooks/useInfiniteUsers";
import { isPostingRestricted } from "../utils/postingRestriction.utils";
import { BanAccountModal } from "./BanAccountModal";
import { SuspendAccountModal } from "./SuspendAccountModal";

const SEARCH_DEBOUNCE_MS = 300;
const USER_ROW_SKELETON_COUNT = 6;
const USER_ROW_CLASS = "rounded-xl border border-border bg-card p-4";

const UserRowSkeleton = () => (
  <div className={USER_ROW_CLASS} aria-hidden>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-6 w-36" />
          <SkeletonBadge />
        </div>
        <Skeleton className="mt-1 h-5 w-80 max-w-full" />
      </div>
      <div className="flex gap-2">
        <SkeletonButton label="Suspend" />
        <SkeletonButton label="Ban" />
      </div>
    </div>
  </div>
);

const STATUS_TONE: Record<AccountStatusValue, "success" | "neutral" | "negative"> = {
  ACTIVE: "success",
  SUSPENDED: "neutral",
  BANNED: "negative",
  CLOSURE_REQUESTED: "neutral",
  ERASURE_PENDING: "neutral",
  ERASED: "neutral",
};

const STATUS_LABELS: Record<AccountStatusValue, string> = {
  ACTIVE: "Active",
  SUSPENDED: "Suspended",
  BANNED: "Banned",
  CLOSURE_REQUESTED: "Closure requested",
  ERASURE_PENDING: "Erasure pending",
  ERASED: "Erased",
};

const formatExpiry = (expiresAt: string | null): string =>
  expiresAt ? `until ${formatDate(expiresAt)}` : "indefinitely";

export const UsersPage = () => {
  const { canUse } = usePlatformPermissions();
  const canModerateAccounts = canUse(PLATFORM_MANAGE_PERMISSION.SUSPENSIONS);
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);

  const {
    data: usersQuery,
    isLoading,
    error,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteUsers(debouncedQuery.trim());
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

      <Input
        className="mt-5 max-w-sm"
        placeholder="Search by name, username, or email…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      <div className="mt-6 space-y-3">
        {!debouncedQuery.trim() && !isLoading && users.length === 0 && (
          <p className="text-sm text-muted-foreground">Start typing to find an account.</p>
        )}
        {isLoading &&
          Array.from({ length: USER_ROW_SKELETON_COUNT }, (_unused, rowIndex) => (
            <UserRowSkeleton key={rowIndex} />
          ))}
        {error && <p className="text-sm text-destructive">Couldn&apos;t load users.</p>}
        {debouncedQuery.trim() && !isLoading && users.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No accounts match &ldquo;{debouncedQuery.trim()}&rdquo;.
          </p>
        )}

        {users.map((user) => {
          const actionError = actionErrorFor(user.id);
          const isAdmin = user.role === "ADMIN";

          return (
            <div key={user.id} className={USER_ROW_CLASS}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-base font-bold text-foreground">
                      {user.name}
                    </h2>
                    <Badge tone={STATUS_TONE[user.accountStatus]} showDot={false}>
                      {STATUS_LABELS[user.accountStatus]}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    @{user.handle} &middot; {user.email} &middot; {user.role.toLowerCase()}
                  </p>
                  {(user.accountStatus === "SUSPENDED" || user.accountStatus === "BANNED") &&
                    user.suspensionReason && (
                      <p className="mt-2 text-sm text-foreground">
                        {user.suspensionReason}
                        <span className="text-muted-foreground">
                          {" "}
                          — {user.accountStatus === "BANNED" ? "banned" : "suspended"}{" "}
                          {formatExpiry(user.suspensionExpiresAt)}
                        </span>
                      </p>
                    )}
                  {isPostingRestricted(user.postingRestrictedUntil) && (
                    <p className="mt-2 text-sm text-foreground">
                      Posting restricted until {formatDate(user.postingRestrictedUntil)}
                    </p>
                  )}
                </div>

                {canModerateAccounts && !isAdmin && (
                  <div className="flex gap-2">
                    {isPostingRestricted(user.postingRestrictedUntil) && (
                      <Button
                        variant="outline"
                        onClick={() => setLiftRestrictionTargetId(user.id)}
                        disabled={anyActionPending}
                      >
                        Lift posting restriction
                      </Button>
                    )}
                    {user.accountStatus === "ACTIVE" && (
                      <>
                        <Button
                          variant="outline"
                          onClick={() => setSuspendTargetId(user.id)}
                          disabled={anyActionPending}
                        >
                          Suspend
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => setBanTargetId(user.id)}
                          disabled={anyActionPending}
                        >
                          Ban
                        </Button>
                      </>
                    )}
                    {user.accountStatus === "SUSPENDED" && (
                      <>
                        <Button
                          onClick={() => unsuspend.mutate(user.id)}
                          disabled={anyActionPending}
                          isLoading={unsuspend.isPending && unsuspend.variables === user.id}
                        >
                          {unsuspend.isPending && unsuspend.variables === user.id
                            ? "Unsuspending…"
                            : "Unsuspend"}
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => setBanTargetId(user.id)}
                          disabled={anyActionPending}
                        >
                          Ban
                        </Button>
                      </>
                    )}
                    {user.accountStatus === "BANNED" && (
                      <Button
                        onClick={() => unban.mutate(user.id)}
                        disabled={anyActionPending}
                        isLoading={unban.isPending && unban.variables === user.id}
                      >
                        {unban.isPending && unban.variables === user.id
                          ? "Lifting ban…"
                          : "Lift ban"}
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {actionError && <p className="mt-3 text-sm text-destructive">{actionError}</p>}
            </div>
          );
        })}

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
