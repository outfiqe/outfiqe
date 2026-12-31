export const RIDERS_QUERY_KEY = ["logistics-riders"] as const;

export const ridersForHubQueryKey = (hubId: string, searchTerm: string) =>
  ["logistics-riders", hubId, searchTerm] as const;

export const RIDER_INVITES_QUERY_KEY = ["logistics-rider-invites"] as const;
