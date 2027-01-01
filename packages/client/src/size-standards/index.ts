import type { ApiClient } from "../client";
import {
  type SizeStandard,
  sizeStandardListSchema,
  type SizeStandardRequestBody,
  sizeStandardSchema,
} from "./sizeStandardSchemas";

export * from "./sizeStandardForm";
export * from "./sizeStandardSchemas";

const SIZE_STANDARDS_PATH = "/size-standards";

export const createSizeStandardsApi = (client: ApiClient) => ({
  async list(): Promise<SizeStandard[]> {
    const { data } = await client.get<SizeStandard[]>(SIZE_STANDARDS_PATH);
    return sizeStandardListSchema.parse(data);
  },

  async create(body: SizeStandardRequestBody): Promise<SizeStandard> {
    const { data } = await client.post<SizeStandard>(SIZE_STANDARDS_PATH, body);
    return sizeStandardSchema.parse(data);
  },

  async update(standardId: string, body: SizeStandardRequestBody): Promise<SizeStandard> {
    const { data } = await client.patch<SizeStandard>(`${SIZE_STANDARDS_PATH}/${standardId}`, body);
    return sizeStandardSchema.parse(data);
  },

  async archive(standardId: string): Promise<void> {
    await client.del(`${SIZE_STANDARDS_PATH}/${standardId}`);
  },
});

export type SizeStandardsApi = ReturnType<typeof createSizeStandardsApi>;
