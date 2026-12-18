import { useApiMutation } from "@outfiqe/hooks";
import { useQueryClient } from "@tanstack/react-query";

import { getErrorMessage } from "@/lib/errorMessages";

import { locationsApi } from "../api/locationsApi";
import { LOCATION_QUERY_KEY } from "../constants/location.constants";

type AreaActiveChange = { locationId: string; isActive: boolean };

export const useCreateArea = (parentId: string, onCreated: () => void) => {
  const queryClient = useQueryClient();
  return useApiMutation({
    mutationFn: (name: string) => locationsApi.createArea(parentId, name),
    successMessage: "Area added.",
    errorMessage: getErrorMessage,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [LOCATION_QUERY_KEY] });
      onCreated();
    },
  });
};

export const useRenameArea = (locationId: string, onRenamed: () => void) => {
  const queryClient = useQueryClient();
  return useApiMutation({
    mutationFn: (name: string) => locationsApi.updateLocation(locationId, { name }),
    successMessage: "Area renamed.",
    errorMessage: getErrorMessage,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [LOCATION_QUERY_KEY] });
      onRenamed();
    },
  });
};

export const useSetAreaActive = (onChanged: () => void) => {
  const queryClient = useQueryClient();
  return useApiMutation({
    mutationFn: ({ locationId, isActive }: AreaActiveChange) =>
      locationsApi.updateLocation(locationId, { isActive }),
    successMessage: (_updatedArea, { isActive }) =>
      isActive ? "Area reactivated." : "Area deactivated.",
    errorMessage: getErrorMessage,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [LOCATION_QUERY_KEY] });
      onChanged();
    },
  });
};
