import {
  RecordFilterChips,
  RecordList,
  RecordRow,
  RecordToolbar,
  StatusBadge,
} from "@outfiqe/components";
import { Button, toast } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { formatDateTime } from "@outfiqe/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { getErrorMessage } from "@/lib/errorMessages";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { announcementsApi } from "../api/announcementsApi";
import {
  type Announcement,
  AnnouncementAudience,
  type AnnouncementAudienceValue,
  AnnouncementStatus,
  type AnnouncementStatusValue,
} from "../api/announcementsSchemas";
import { ANNOUNCEMENT_STATUS_DESCRIPTION } from "../constants/announcementStatus.constants";
import { useInfiniteAnnouncements } from "../hooks/useInfiniteAnnouncements";
import { ComposeAnnouncementModal } from "./ComposeAnnouncementModal";
import { SendConfirmationModal } from "./SendConfirmationModal";

const NEW_ANNOUNCEMENT_TARGET = "new" as const;
type ComposeTarget = Announcement | typeof NEW_ANNOUNCEMENT_TARGET;

const DEFAULT_ANNOUNCEMENT_STATUS: AnnouncementStatusValue = AnnouncementStatus.DRAFT;
const TABS: AnnouncementStatusValue[] = [
  AnnouncementStatus.DRAFT,
  AnnouncementStatus.SCHEDULED,
  AnnouncementStatus.SENDING,
  AnnouncementStatus.SENT,
  AnnouncementStatus.CANCELED,
];
const ANNOUNCEMENT_STATUS_FILTER = oneOfFilter<AnnouncementStatusValue>(
  TABS,
  DEFAULT_ANNOUNCEMENT_STATUS,
);

const AUDIENCE_LABELS: Record<AnnouncementAudienceValue, string> = {
  [AnnouncementAudience.EVERYONE]: "Everyone",
  [AnnouncementAudience.CUSTOMERS]: "Customers",
  [AnnouncementAudience.APPROVED_CREATORS]: "Approved muses",
  [AnnouncementAudience.BRAND_OWNERS]: "Brand owners",
  [AnnouncementAudience.STAFF]: "Staff",
};

const STATUS_OPTIONS = TABS.map((status) => ({
  value: status,
  label: ANNOUNCEMENT_STATUS_DESCRIPTION[status].label,
}));

const describeAudience = (announcement: Announcement): string =>
  announcement.audiences.map((audience) => AUDIENCE_LABELS[audience]).join(", ");

export const AnnouncementsListSection = () => {
  const [tab, setTab] = useSearchFilter("status", ANNOUNCEMENT_STATUS_FILTER);
  const [composeTarget, setComposeTarget] = useState<ComposeTarget | null>(null);
  const [sendTarget, setSendTarget] = useState<Announcement | null>(null);
  const queryClient = useQueryClient();
  const { canUse } = usePlatformPermissions();
  const canManageAnnouncements = canUse(PLATFORM_MANAGE_PERMISSION.ANNOUNCEMENTS);

  const {
    data: announcementsQuery,
    isLoading,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteAnnouncements(tab);
  const announcements = announcementsQuery?.pages.flatMap((page) => page.announcements) ?? [];

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin-announcements"] });

  const cancelAnnouncement = useApiMutation({
    successMessage: "Announcement cancelled.",
    mutationFn: (id: string) => announcementsApi.cancel(id),
    invalidateKeys: [["admin-announcements"]],
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  const closeCompose = () => setComposeTarget(null);
  const closeSend = () => setSendTarget(null);

  return (
    <div>
      <RecordToolbar>
        <RecordFilterChips
          label="Announcement status"
          options={STATUS_OPTIONS}
          value={tab}
          onChange={setTab}
        />
        {canManageAnnouncements && (
          <Button size="sm" onClick={() => setComposeTarget(NEW_ANNOUNCEMENT_TARGET)}>
            New announcement
          </Button>
        )}
      </RecordToolbar>

      <RecordList
        label="Announcements"
        noun={{ singular: "announcement", plural: "announcements" }}
        records={announcements}
        renderRecord={(announcement) => {
          const { id, title, body, status, resolvedAudienceCount, recipientCount } = announcement;
          const isDraft = status === AnnouncementStatus.DRAFT;
          const isScheduled = status === AnnouncementStatus.SCHEDULED;
          const isCancellingThis =
            cancelAnnouncement.isPending && cancelAnnouncement.variables === id;
          return (
            <RecordRow
              title={title}
              details={
                <>
                  <span className="block">{body}</span>
                  <span className="block">
                    {describeAudience(announcement)} · ~{resolvedAudienceCount.toLocaleString()}{" "}
                    people
                    {isScheduled && ` · sends ${formatDateTime(announcement.scheduledAt)}`}
                    {status === AnnouncementStatus.SENDING && " · sending now…"}
                    {status === AnnouncementStatus.SENT &&
                      ` · sent to ${(recipientCount ?? 0).toLocaleString()} people on ${formatDateTime(announcement.sentAt)}`}
                  </span>
                </>
              }
              trailing={<StatusBadge {...ANNOUNCEMENT_STATUS_DESCRIPTION[status]} />}
              actions={
                canManageAnnouncements &&
                (isDraft || isScheduled) && (
                  <>
                    {isDraft && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setComposeTarget(announcement)}
                        >
                          Edit
                        </Button>
                        <Button size="sm" onClick={() => setSendTarget(announcement)}>
                          Send
                        </Button>
                      </>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => cancelAnnouncement.mutate(id)}
                      disabled={cancelAnnouncement.isPending}
                      isLoading={isCancellingThis}
                    >
                      {isDraft ? "Discard" : "Cancel"}
                    </Button>
                  </>
                )
              }
            />
          );
        }}
        emptyMessage="No announcements here yet."
        isLoading={isLoading}
        errorMessage={error ? "Couldn't load announcements." : null}
        onRetry={() => void refetch()}
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
      />

      {composeTarget !== null && (
        <ComposeAnnouncementModal
          key={
            composeTarget === NEW_ANNOUNCEMENT_TARGET ? NEW_ANNOUNCEMENT_TARGET : composeTarget.id
          }
          announcement={composeTarget === NEW_ANNOUNCEMENT_TARGET ? null : composeTarget}
          onClose={closeCompose}
          onSaved={async () => {
            await invalidate();
            closeCompose();
          }}
        />
      )}
      {sendTarget && (
        <SendConfirmationModal
          key={sendTarget.id}
          announcement={sendTarget}
          onClose={closeSend}
          onSent={async () => {
            await invalidate();
            closeSend();
          }}
        />
      )}
    </div>
  );
};
