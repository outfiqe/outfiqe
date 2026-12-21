import { Popover, PopoverContent, PopoverTrigger } from "@outfiqe/design-system";
import { Building2, Check, ChevronDown } from "lucide-react";

import { buildTenantWorkspaceUrl, getCurrentTenantSubdomain } from "@/lib/tenantHost";

import type { MyWorkspace } from "../api/workspacesSchemas";
import { useMyWorkspaces } from "../hooks/useMyWorkspaces";

const MIN_WORKSPACES_TO_SWITCH = 2;

const WorkspaceLink = ({
  workspace,
  isCurrent,
}: {
  workspace: MyWorkspace;
  isCurrent: boolean;
}) => (
  <a
    href={buildTenantWorkspaceUrl(workspace.subdomain)}
    aria-current={isCurrent ? "true" : undefined}
    className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm text-foreground outline-none hover:bg-muted focus-visible:bg-muted"
  >
    <span className="min-w-0">
      <span className="block truncate font-medium">{workspace.name}</span>
      <span className="block text-xs text-muted-foreground">
        {workspace.isBrandWorkspace ? "Brand workspace" : "Workspace"}
      </span>
    </span>
    {isCurrent && <Check className="size-4 shrink-0" aria-hidden />}
  </a>
);

export const WorkspaceSwitcher = () => {
  const { data: workspaces = [] } = useMyWorkspaces();

  if (workspaces.length < MIN_WORKSPACES_TO_SWITCH) return null;

  const currentSubdomain = getCurrentTenantSubdomain();
  const currentWorkspace = workspaces.find(({ subdomain }) => subdomain === currentSubdomain);

  return (
    <Popover>
      <PopoverTrigger
        aria-label="Switch workspace"
        className="flex h-9 max-w-48 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring max-sm:size-11 max-sm:justify-center max-sm:px-0"
      >
        <Building2 className="size-4 shrink-0" aria-hidden />
        <span className="hidden truncate sm:inline">{currentWorkspace?.name ?? "Workspaces"}</span>
        <ChevronDown className="size-3.5 shrink-0 max-sm:hidden" aria-hidden />
      </PopoverTrigger>
      <PopoverContent className="w-64 p-2">
        <nav aria-label="Your workspaces">
          <ul>
            {workspaces.map((workspace) => (
              <li key={workspace.id}>
                <WorkspaceLink
                  workspace={workspace}
                  isCurrent={workspace.subdomain === currentSubdomain}
                />
              </li>
            ))}
          </ul>
        </nav>
      </PopoverContent>
    </Popover>
  );
};
