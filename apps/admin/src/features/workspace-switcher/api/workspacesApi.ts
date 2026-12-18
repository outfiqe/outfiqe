import { apiClient } from "@/lib/apiClient";

import { type MyWorkspace, myWorkspacesSchema } from "./workspacesSchemas";

export const workspacesApi = {
  async listMine(): Promise<MyWorkspace[]> {
    const res = await apiClient.get<MyWorkspace[]>("/crm/my-workspaces");
    return myWorkspacesSchema.parse(res.data);
  },
};
