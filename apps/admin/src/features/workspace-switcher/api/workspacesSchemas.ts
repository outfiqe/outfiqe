import { z } from "zod";

export const myWorkspaceSchema = z.object({
  id: z.string(),
  name: z.string(),
  subdomain: z.string(),
  isBrandWorkspace: z.boolean(),
});
export type MyWorkspace = z.infer<typeof myWorkspaceSchema>;

export const myWorkspacesSchema = z.array(myWorkspaceSchema);
