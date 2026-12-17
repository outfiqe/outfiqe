import { z } from "zod";

export const ACTIVITY_OUTCOME = { SUCCESS: "SUCCESS", DENIED: "DENIED" } as const;

export type ChangeValue =
  string | number | boolean | null | ChangeValue[] | { [field: string]: ChangeValue };

const changeValueSchema: z.ZodType<ChangeValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(changeValueSchema),
    z.record(z.string(), changeValueSchema),
  ]),
);

const fieldChangeSchema = z.object({ from: changeValueSchema, to: changeValueSchema });

export const brandActivityEntrySchema = z.object({
  id: z.string(),
  action: z.string(),
  outcome: z.enum(ACTIVITY_OUTCOME),
  attemptedPermission: z.string().nullable(),
  actorUserId: z.string().nullable(),
  actorName: z.string(),
  actorAvatarUrl: z.string().nullable(),
  actorBrandRole: z.enum(["OWNER", "STAFF"]),
  targetType: z.string(),
  targetId: z.string().nullable(),
  changes: z.record(z.string(), fieldChangeSchema),
  createdAt: z.string(),
});
export type BrandActivityEntry = z.infer<typeof brandActivityEntrySchema>;

export const brandActivityPageSchema = z.object({
  entries: z.array(brandActivityEntrySchema),
  nextCursor: z.string().nullable(),
});
export type BrandActivityPage = z.infer<typeof brandActivityPageSchema>;

export const brandActivityFilterOptionsSchema = z.object({
  areas: z.array(z.string()),
  actors: z.array(z.object({ id: z.string(), name: z.string() })),
});
export type BrandActivityFilterOptions = z.infer<typeof brandActivityFilterOptionsSchema>;

export type BrandActivityFilters = {
  actorUserId?: string;
  area?: string;
  from?: string;
  to?: string;
};
