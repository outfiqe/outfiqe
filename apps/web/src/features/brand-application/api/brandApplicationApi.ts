import { apiClient } from "@/shared/lib/apiClient";

import type { BrandApplicationInput } from "../schemas/brandApplication.schema";

export const brandApplicationApi = {
  async submit({ location, ...application }: BrandApplicationInput): Promise<void> {
    await apiClient.post(
      "/brand-applications",
      location ? { ...application, locationId: location.locationId } : application,
    );
  },
};
