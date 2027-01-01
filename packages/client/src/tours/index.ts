import type { ApiClient } from "../client";
import {
  type RecordTourOutcomeInput,
  type TourProgress,
  type TourProgressList,
  tourProgressListSchema,
  tourProgressSchema,
} from "./toursSchemas";

export * from "./hasSeenTour";
export * from "./toursSchemas";
export * from "./withRecordedOutcome";

export const createToursApi = (client: ApiClient) => ({
  async listMine(): Promise<TourProgressList> {
    const { data } = await client.get<TourProgressList>("/tours/me");
    return tourProgressListSchema.parse(data);
  },

  async recordOutcome({
    tourKey,
    version,
    outcome,
  }: RecordTourOutcomeInput): Promise<TourProgress> {
    const { data } = await client.put<TourProgress>(`/tours/me/${tourKey}`, { version, outcome });
    return tourProgressSchema.parse(data);
  },
});

export type ToursApi = ReturnType<typeof createToursApi>;
