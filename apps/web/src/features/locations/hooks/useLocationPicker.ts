"use client";

import { useState } from "react";

import type { LocationCity, LocationSelection } from "../schemas/locationSchemas";
import {
  findProvinceId,
  type ProvinceChoice,
  resolveProvinceId,
  toCityRows,
} from "../utils/locationPicker.utils";
import { useLocationChildren } from "./useLocationChildren";
import { useLocationCities } from "./useLocationCities";
import { useLocationView } from "./useLocationView";

type UseLocationPickerOptions = {
  value: LocationSelection | null;
  onChange: (selection: LocationSelection | null) => void;
};

export const useLocationPicker = ({ value, onChange }: UseLocationPickerOptions) => {
  const currentLocationId = value?.locationId ?? null;
  const [provinceChoice, setProvinceChoice] = useState<ProvinceChoice | null>(null);
  const [typedCityQuery, setTypedCityQuery] = useState<string | null>(null);

  const {
    data: provinces = [],
    isLoading: isLoadingProvinces,
    isError: hasProvincesFailed,
  } = useLocationChildren(null);
  const { data: currentLocation } = useLocationView(currentLocationId);
  const currentProvinceId = findProvinceId(currentLocation);

  const provinceId = resolveProvinceId(provinceChoice, currentLocationId, currentProvinceId);
  const selectedProvince = provinces.find(({ id }) => id === provinceId) ?? null;
  const isSelectedProvinceDeliverable = selectedProvince?.isDeliverable ?? true;

  const {
    data: cities = [],
    isLoading: isLoadingCities,
    isError: hasCitiesFailed,
  } = useLocationCities(isSelectedProvinceDeliverable ? provinceId : null);

  const isValueInShownProvince =
    currentProvinceId === provinceId || cities.some(({ id }) => id === currentLocationId);
  const selectedCityLabel = value !== null && isValueInShownProvince ? value.label : "";

  const chooseProvince = (nextProvinceId: string | null) => {
    setProvinceChoice({ anchorLocationId: currentLocationId, provinceId: nextProvinceId });
    setTypedCityQuery(null);
    if (currentLocationId !== null && nextProvinceId !== currentProvinceId) onChange(null);
  };

  const chooseCity = ({ id, label }: LocationCity) => {
    setProvinceChoice({ anchorLocationId: id, provinceId });
    setTypedCityQuery(null);
    onChange({ locationId: id, label });
  };

  return {
    provinces,
    provinceId,
    selectedProvince,
    isSelectedProvinceDeliverable,
    isLoadingProvinces,
    hasProvincesFailed,
    cityRows: toCityRows(cities, typedCityQuery ?? ""),
    cityInputText: typedCityQuery ?? selectedCityLabel,
    canChooseCity: provinceId !== null && isSelectedProvinceDeliverable,
    isLoadingCities,
    hasCitiesFailed,
    typeCityQuery: setTypedCityQuery,
    resetCityQuery: () => setTypedCityQuery(null),
    chooseProvince,
    chooseCity,
  };
};
