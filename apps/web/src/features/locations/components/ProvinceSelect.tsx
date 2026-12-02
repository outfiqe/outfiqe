"use client";

import { Select } from "@outfiqe/design-system";
import { forwardRef } from "react";

import { LOCATION_MESSAGES, NO_PROVINCE_OPTION_VALUE } from "../constants/location.constants";
import type { LocationChild } from "../schemas/locationSchemas";

type ProvinceSelectProps = Omit<
  React.ComponentPropsWithoutRef<typeof Select>,
  "value" | "onChange" | "children"
> & {
  provinces: LocationChild[];
  provinceId: string | null;
  isLoading: boolean;
  limitsToDeliverablePlaces: boolean;
  onChooseProvince: (provinceId: string | null) => void;
};

export const ProvinceSelect = forwardRef<HTMLSelectElement, ProvinceSelectProps>(
  (
    {
      provinces,
      provinceId,
      isLoading,
      limitsToDeliverablePlaces,
      onChooseProvince,
      disabled,
      ...selectProps
    },
    ref,
  ) => (
    <Select
      {...selectProps}
      ref={ref}
      disabled={disabled || isLoading}
      value={provinceId ?? NO_PROVINCE_OPTION_VALUE}
      onChange={({ target }) =>
        onChooseProvince(target.value === NO_PROVINCE_OPTION_VALUE ? null : target.value)
      }
    >
      <option value={NO_PROVINCE_OPTION_VALUE}>
        {isLoading ? LOCATION_MESSAGES.PROVINCE_LOADING : LOCATION_MESSAGES.PROVINCE_PLACEHOLDER}
      </option>
      {provinces.map(({ id, shortName, isDeliverable }) => {
        const isOffLimits = limitsToDeliverablePlaces && !isDeliverable;
        return (
          <option key={id} value={id} disabled={isOffLimits}>
            {isOffLimits
              ? `${shortName} ${LOCATION_MESSAGES.PROVINCE_NOT_DELIVERABLE_SUFFIX}`
              : shortName}
          </option>
        );
      })}
    </Select>
  ),
);
ProvinceSelect.displayName = "ProvinceSelect";
