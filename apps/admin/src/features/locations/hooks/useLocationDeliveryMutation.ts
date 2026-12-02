import { useApiMutation } from "@outfiqe/hooks";
import { useQueryClient } from "@tanstack/react-query";

import { getErrorMessage } from "@/lib/errorMessages";

import { locationsApi } from "../api/locationsApi";
import { LOCATION_QUERY_KEY } from "../constants/location.constants";

type LocationDeliveryChange = { locationId: string; isDeliveryEnabled: boolean };

export const useSetLocationDelivery = (onChanged: () => void) => {
  const queryClient = useQueryClient();
  return useApiMutation({
    mutationFn: ({ locationId, isDeliveryEnabled }: LocationDeliveryChange) =>
      locationsApi.updateLocation(locationId, { isDeliveryEnabled }),
    successMessage: ({ shortName }, { isDeliveryEnabled }) =>
      isDeliveryEnabled
        ? `Delivery turned on for ${shortName}.`
        : `Delivery turned off for ${shortName}.`,
    errorMessage: getErrorMessage,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [LOCATION_QUERY_KEY] });
      onChanged();
    },
  });
};
