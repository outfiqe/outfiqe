import { formatDate } from "@outfiqe/utils";

import type { MuseEligibilityCriteria } from "../api/creatorsSchemas";

export type EligibilityCriterionRow = {
  id: string;
  label: string;
  current: string;
  required: string;
  met: boolean;
};

const pluralize = (count: number, singular: string): string =>
  `${count} ${count === 1 ? singular : `${singular}s`}`;

const toCleanRecordCurrent = ({
  met,
  restrictedUntil,
  lastViolationAt,
}: MuseEligibilityCriteria["cleanRecord"]): string => {
  if (restrictedUntil) return `Restricted until ${formatDate(restrictedUntil)}`;
  if (!met && lastViolationAt) return `Last violation ${formatDate(lastViolationAt)}`;
  return "No recent violations";
};

export const toEligibilityCriterionRows = ({
  followers,
  qualifiedViews,
  accountAge,
  activeWeeks,
  cleanRecord,
}: MuseEligibilityCriteria): EligibilityCriterionRow[] => [
  {
    id: "followers",
    label: "Followers",
    current: String(followers.current),
    required: String(followers.required),
    met: followers.met,
  },
  {
    id: "qualifiedViews",
    label: `Qualified views (last ${pluralize(qualifiedViews.windowDays, "day")})`,
    current: String(qualifiedViews.current),
    required: String(qualifiedViews.required),
    met: qualifiedViews.met,
  },
  {
    id: "accountAge",
    label: "Account age",
    current: pluralize(accountAge.currentDays, "day"),
    required: pluralize(accountAge.requiredDays, "day"),
    met: accountAge.met,
  },
  {
    id: "activeWeeks",
    label: `Active weeks (last ${pluralize(activeWeeks.windowWeeks, "week")})`,
    current: String(activeWeeks.current),
    required: String(activeWeeks.required),
    met: activeWeeks.met,
  },
  {
    id: "cleanRecord",
    label: "Clean record",
    current: toCleanRecordCurrent(cleanRecord),
    required: "No recent violations",
    met: cleanRecord.met,
  },
];
