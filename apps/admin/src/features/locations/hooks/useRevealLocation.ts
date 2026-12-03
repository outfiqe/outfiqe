import { useApiMutation } from "@outfiqe/hooks";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";

import type { LocationChild, LocationView } from "../api/locationsSchemas";
import { LOCATION_REVEAL_ERROR } from "../constants/locationMessages";
import { managedLocationChildrenQueryOptions } from "./useManagedLocationChildren";

export type RevealedLocation = {
  trail: LocationChild[];
  placeId: string;
};

const loadTrailToParent = async (
  queryClient: QueryClient,
  { path }: LocationView,
): Promise<LocationChild[]> => {
  const trail: LocationChild[] = [];
  let parentId: string | null = null;
  for (const { id: ancestorId } of path) {
    const siblings = await queryClient.fetchQuery(managedLocationChildrenQueryOptions(parentId));
    const ancestor = siblings.find(({ id }) => id === ancestorId);
    if (!ancestor) throw new Error(LOCATION_REVEAL_ERROR);
    trail.push(ancestor);
    parentId = ancestorId;
  }
  await queryClient.fetchQuery(managedLocationChildrenQueryOptions(parentId));
  return trail;
};

export const useRevealLocation = (onRevealed: (revealed: RevealedLocation) => void) => {
  const queryClient = useQueryClient();
  return useApiMutation({
    mutationFn: async (place: LocationView): Promise<RevealedLocation> => ({
      trail: await loadTrailToParent(queryClient, place),
      placeId: place.id,
    }),
    errorMessage: () => LOCATION_REVEAL_ERROR,
    onSuccess: onRevealed,
  });
};
