import type { StatusDescription } from "@outfiqe/components";

import { AnnouncementStatus, type AnnouncementStatusValue } from "../api/announcementsSchemas";

export const ANNOUNCEMENT_STATUS_DESCRIPTION: Record<AnnouncementStatusValue, StatusDescription> = {
  [AnnouncementStatus.DRAFT]: { label: "Draft", tone: "neutral" },
  [AnnouncementStatus.SCHEDULED]: { label: "Scheduled", tone: "positive" },
  [AnnouncementStatus.SENDING]: { label: "Sending", tone: "positive" },
  [AnnouncementStatus.SENT]: { label: "Sent", tone: "positive" },
  [AnnouncementStatus.CANCELED]: { label: "Cancelled", tone: "negative" },
};
