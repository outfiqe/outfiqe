import { millisecondsInMinute } from "date-fns/constants";

export const BRAND_SELLING_ENFORCEMENT_KEY = "compliance.brandSellingRequirementsEnforced";

export const COMPLIANCE_SETTING_KEY_PREFIX = "compliance.";

const SELLING_HOLD_SWEEP_MINUTES = 5;

export const SELLING_HOLD_SWEEP_INTERVAL_MS = SELLING_HOLD_SWEEP_MINUTES * millisecondsInMinute;
