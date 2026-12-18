import type { BrandReturnSource, BrandReturnStatus } from "../api/brandReturnsSchemas";

export const BRAND_RETURN_STATUS_LABEL: Record<BrandReturnStatus, string> = {
  AT_HUB: "At the Outfiqe hub",
  ON_ROUND: "On its way to you",
  DROPPED_OFF: "Handed to you, please confirm",
  CONFIRMED: "Received",
};

export const BRAND_RETURN_SOURCE_LABEL: Record<BrandReturnSource, string> = {
  PARCEL_RETURNED: "The customer didn't take the parcel",
  FAILED_INSPECTION: "Failed our quality check",
};

export const AUTO_CONFIRMED_LABEL = "Received (confirmed automatically)";
