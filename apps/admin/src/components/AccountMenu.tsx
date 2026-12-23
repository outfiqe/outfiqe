import { Popover, PopoverContent, PopoverTrigger } from "@outfiqe/design-system";
import { getAvatarColor, initialsFor } from "@outfiqe/utils";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { useAuth } from "@/features/auth/components/AuthContext";
import { useCrmPermissions } from "@/features/crm/hooks/useCrmPermissions";
import { buildBrandPublicPageUrl } from "@/lib/mainSiteUrl";
import { isOnTenantHost } from "@/lib/tenantHost";

export const AccountMenu = () => {
  const { state, logout } = useAuth();
  const navigate = useNavigate();
  const { organization } = useCrmPermissions();
  const [isOpen, setIsOpen] = useState(false);

  if (state.status !== "signed-in") return null;

  const { user } = state;
  const { avatarUrl, id, name } = user;
  const isTenantUser = !user.hasPlatformAccess && isOnTenantHost();
  const linkedBrandId = organization?.linkedBrandId ?? null;

  const openProfileEditor = () => {
    setIsOpen(false);
    void navigate({ to: "/profile" });
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger
        aria-label="Your account"
        className="block size-9 shrink-0 cursor-pointer overflow-hidden rounded-full bg-muted outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring max-sm:size-11"
      >
        <div
          className="flex size-full items-center justify-center bg-cover bg-center"
          style={avatarUrl ? { backgroundImage: `url(${avatarUrl})` } : undefined}
        >
          {!avatarUrl && (
            <span
              aria-hidden
              className="flex size-full items-center justify-center text-xs font-bold text-white"
              style={{ backgroundColor: getAvatarColor(id) }}
            >
              {initialsFor(name)}
            </span>
          )}
        </div>
      </PopoverTrigger>

      <PopoverContent aria-label="Your account" className="w-56 rounded-xl p-2">
        <p className="truncate px-3 py-2 text-sm font-semibold text-foreground">{name}</p>

        <button
          type="button"
          onClick={openProfileEditor}
          className="block w-full rounded-lg px-3 py-2 text-left text-sm text-foreground hover:bg-muted"
        >
          Edit profile
        </button>

        {isTenantUser && (
          <a
            href={`${window.location.origin}/profile`}
            className="block rounded-lg px-3 py-2 text-sm text-foreground hover:bg-muted"
          >
            My Outfiqe profile
          </a>
        )}

        {linkedBrandId && (
          <a
            href={buildBrandPublicPageUrl(linkedBrandId)}
            className="block rounded-lg px-3 py-2 text-sm text-foreground hover:bg-muted"
          >
            View brand page
          </a>
        )}

        <div className="my-1.5 h-px bg-border" />
        <button
          type="button"
          onClick={() => logout()}
          className="block w-full rounded-lg px-3 py-2 text-left text-sm text-foreground hover:bg-muted"
        >
          Sign out
        </button>
      </PopoverContent>
    </Popover>
  );
};
