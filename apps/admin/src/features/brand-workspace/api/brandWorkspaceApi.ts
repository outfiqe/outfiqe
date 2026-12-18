import { z } from "zod";

import { apiClient } from "@/lib/apiClient";

const brandWorkspaceSeatsSchema = z.object({
  seats: z.object({
    used: z.number().int().nonnegative(),
    limit: z.number().int().nonnegative().nullable(),
  }),
});
const brandWorkspaceResponseSchema = brandWorkspaceSeatsSchema.nullable();

export type BrandSeatUsage = z.infer<typeof brandWorkspaceSeatsSchema>["seats"];

export const brandWorkspaceApi = {
  async getSeatUsage(): Promise<BrandSeatUsage | null> {
    const res = await apiClient.get<unknown>("/brands/me/workspace");
    return brandWorkspaceResponseSchema.parse(res.data)?.seats ?? null;
  },
};
