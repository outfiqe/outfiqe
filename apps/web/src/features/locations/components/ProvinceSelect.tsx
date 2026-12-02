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
  onChooseProvince: (provinceId: string | null) => void;
};

export const ProvinceSelect = forwardRef<HTMLSelectElement, ProvinceSelectProps>(
  ({ provinces, provinceId, isLoading, onChooseProvince, disabled, ...selectProps }, ref) => (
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
      {provinces.map(({ id, shortName, isDeliverable }) => (
        <option key={id} value={id} disabled={!isDeliverable}>
          {isDeliverable
            ? shortName
            : `${shortName} ${LOCATION_MESSAGES.PROVINCE_NOT_DELIVERABLE_SUFFIX}`}
        </option>
      ))}
    </Select>
  ),
);
ProvinceSelect.displayName = "ProvinceSelect";
