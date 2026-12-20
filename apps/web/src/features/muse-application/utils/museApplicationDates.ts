import {
  MUSE_APPLICATION_DATE_LOCALE,
  MUSE_APPLICATION_TIME_ZONE,
} from "../constants/museApplication.constants";

const museDateFormat = new Intl.DateTimeFormat(MUSE_APPLICATION_DATE_LOCALE, {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: MUSE_APPLICATION_TIME_ZONE,
});

export const formatMuseDate = (isoDate: string): string => museDateFormat.format(new Date(isoDate));
