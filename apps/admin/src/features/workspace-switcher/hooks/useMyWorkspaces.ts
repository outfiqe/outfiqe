import { MS_PER_MINUTE } from "@outfiqe/utils";
import { useQuery } from "@tanstack/react-query";

import { workspacesApi } from "../api/workspacesApi";

const MY_WORKSPACES_STALE_MINUTES = 5;

export const useMyWorkspaces = () =>
  useQuery({
    queryKey: ["my-workspaces"],
    queryFn: workspacesApi.listMine,
    staleTime: MY_WORKSPACES_STALE_MINUTES * MS_PER_MINUTE,
    retry: false,
  });
