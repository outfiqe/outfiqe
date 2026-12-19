import type { DiscoveryStatus } from "../../feed/api/exploreFeedSchemas";

export const DISCOVERY_STATUS_NOTE: Record<Exclude<DiscoveryStatus, "ELIGIBLE">, string> = {
  HELD_NEW_ACCOUNT:
    "Only your followers and profile visitors see this for now. New accounts join Explore after their first week.",
  HELD_REVIEW: "This post is being reviewed and is only visible to you.",
  SUPPRESSED: "This post isn't shown in Explore.",
};
