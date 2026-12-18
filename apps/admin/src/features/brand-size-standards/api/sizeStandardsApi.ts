import { apiClient } from "@/lib/apiClient";

import {
  type SizeStandard,
  sizeStandardListSchema,
  type SizeStandardRequestBody,
  sizeStandardSchema,
} from "./sizeStandardsSchemas";

const SIZE_STANDARDS_PATH = "/size-standards";

export const sizeStandardsApi = {
  async list(): Promise<SizeStandard[]> {
    const res = await apiClient.get<SizeStandard[]>(SIZE_STANDARDS_PATH);
    return sizeStandardListSchema.parse(res.data);
  },

  async create(body: SizeStandardRequestBody): Promise<SizeStandard> {
    const res = await apiClient.post<SizeStandard>(SIZE_STANDARDS_PATH, body);
    return sizeStandardSchema.parse(res.data);
  },

  async update(standardId: string, body: SizeStandardRequestBody): Promise<SizeStandard> {
    const res = await apiClient.patch<SizeStandard>(`${SIZE_STANDARDS_PATH}/${standardId}`, body);
    return sizeStandardSchema.parse(res.data);
  },

  async archive(standardId: string): Promise<void> {
    await apiClient.del(`${SIZE_STANDARDS_PATH}/${standardId}`);
  },
};
