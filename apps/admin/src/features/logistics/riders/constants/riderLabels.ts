import type { StatusDescription } from "@outfiqe/components";

import {
  IDENTITY_DOCUMENT_TYPE,
  type IdentityDocumentType,
  RIDER_EMPLOYMENT_TYPE,
  RIDER_STATUS,
  type RiderEmploymentType,
  type RiderStatus,
} from "../api/ridersSchemas";

export const RIDER_STATUS_DESCRIPTION: Record<RiderStatus, StatusDescription> = {
  [RIDER_STATUS.PENDING_VERIFICATION]: { label: "Needs ID check", tone: "positive" },
  [RIDER_STATUS.ACTIVE]: { label: "Active", tone: "success" },
  [RIDER_STATUS.SUSPENDED]: { label: "Suspended", tone: "negative" },
  [RIDER_STATUS.OFFBOARDED]: { label: "Offboarded", tone: "neutral" },
};

export const RIDER_EMPLOYMENT_TYPE_LABELS: Record<RiderEmploymentType, string> = {
  [RIDER_EMPLOYMENT_TYPE.EMPLOYEE]: "Employee",
  [RIDER_EMPLOYMENT_TYPE.CONTRACTOR]: "Contractor",
};

export const IDENTITY_DOCUMENT_TYPE_LABELS: Record<IdentityDocumentType, string> = {
  [IDENTITY_DOCUMENT_TYPE.CITIZENSHIP]: "Citizenship card",
  [IDENTITY_DOCUMENT_TYPE.DRIVING_LICENCE]: "Driving licence",
  [IDENTITY_DOCUMENT_TYPE.PASSPORT]: "Passport",
  [IDENTITY_DOCUMENT_TYPE.NATIONAL_ID]: "National ID",
};
