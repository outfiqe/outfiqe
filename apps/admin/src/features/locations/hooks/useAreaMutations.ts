import { useApiMutation } from "@outfiqe/hooks";
import { useQueryClient } from "@tanstack/react-query";

import { getErrorMessage } from "@/lib/errorMessages";

import { locationsApi } from "../api/locationsApi";
import { LOCATION_QUERY_KEY } from "../constants/location.constants";
import { locationChildrenQueryKey } from "./useLocationChildren";

type AreaActiveChange = { locationId: string; isActive: boolean };

export const useCreateArea = (parentId: string, onCreated: () => void) => {
  const queryClient = useQueryClient();
  return useApiMutation({
    mutationFn: (name: string) => locationsApi.createArea(parentId, name),
    successMessage: "Area added.",
    errorMessage: getErrorMessage,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: locationChildrenQueryKey(parentId) });
      onCreated();
    },
  });
};

export const useRenameArea = (locationId: string, onRenamed: () => void) => {
  const queryClient = useQueryClient();
  return useApiMutation({
    mutationFn: (name: string) => locationsApi.updateArea(locationId, { name }),
    successMessage: "Area renamed.",
    errorMessage: getErrorMessage,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [LOCATION_QUERY_KEY] });
      onRenamed();
    },
  });
};

export const useSetAreaActive = (onChanged: (change: AreaActiveChange) => void) =>
  useApiMutation({
    mutationFn: ({ locationId, isActive }: AreaActiveChange) =>
      locationsApi.updateArea(locationId, { isActive }),
    successMessage: (_updatedArea, { isActive }) =>
      isActive ? "Area reactivated." : "Area deactivated.",
    errorMessage: getErrorMessage,
    onSuccess: (_updatedArea, change) => onChanged(change),
  });
