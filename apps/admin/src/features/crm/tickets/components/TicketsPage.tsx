import { zodResolver } from "@hookform/resolvers/zod";
import {
  RecordFilterChips,
  RecordList,
  RecordRow,
  RecordToolbar,
  StatusBadge,
} from "@outfiqe/components";
import {
  Button,
  DateInput,
  Form,
  FormBanner,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Modal,
  Select,
} from "@outfiqe/design-system";
import { useApiMutation, useInfiniteCursorPage } from "@outfiqe/hooks";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import { getErrorMessage } from "@/lib/errorMessages";
import { FORM_VALIDATION_MODE } from "@/lib/formValidation";
import { useRecordSearch } from "@/lib/useRecordSearch";
import { oneOfFilter, rawTextFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { toDayRange } from "../../activities/utils/taskDue.utils";
import { PlanGateBanner } from "../../billing/components/PlanGateBanner";
import { CrmMemberFilter, UNASSIGNED_FILTER } from "../../components/CrmMemberFilter";
import { CrmPageHeader } from "../../components/CrmPageHeader";
import { CRM_PAGE_TEXT } from "../../constants/crmPageContent";
import { useCrmPermissions } from "../../hooks/useCrmPermissions";
import { useNewRecordModal } from "../../hooks/useNewRecordModal";
import {
  CustomerSearchField,
  type SelectedCustomer,
} from "../../relationships/components/CustomerSearchField";
import { formatDate, toPlainWords } from "../../utils/format.utils";
import { crmTicketsApi } from "../api/ticketsApi";
import { TICKET_STATUSES, TICKET_TYPES } from "../api/ticketsSchemas";
import { TICKETS_QUERY_KEY } from "../constants/ticketQueryKeys";
import { TICKET_STATUS_DESCRIPTION } from "../constants/ticketStatus";
import {
  NO_STATUS_FILTER,
  STILL_OPEN_FILTER,
  type TicketStatusFilter,
} from "../constants/ticketStatusFilter";
import { useTicketCounts } from "../hooks/useTicketCounts";
import { ticketFormSchema, type TicketFormValues } from "../schemas/ticketForm.schema";
import { countForStatusFilter, toStatusParams } from "../utils/ticketStatusFilter.utils";

const TICKET_STATUS_FILTER = oneOfFilter<TicketStatusFilter>(
  [...TICKET_STATUSES, STILL_OPEN_FILTER],
  NO_STATUS_FILTER,
);

const STATUS_FILTER_OPTIONS: { value: TicketStatusFilter; label: string }[] = [
  { value: NO_STATUS_FILTER, label: "All" },
  { value: STILL_OPEN_FILTER, label: "Still open" },
  ...TICKET_STATUSES.map((status) => ({
    value: status,
    label: TICKET_STATUS_DESCRIPTION[status].label,
  })),
];
const TICKET_NOUN = { singular: "ticket", plural: "tickets" };

const toAssigneeParams = (assigneeFilter: string) => {
  if (assigneeFilter === UNASSIGNED_FILTER) return { unassignedOnly: "true" } as const;
  return assigneeFilter ? { assigneeMembershipId: assigneeFilter } : {};
};

const LABEL_CLASS = "text-xs font-normal text-muted-foreground";

const NewTicketModal = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const [customer, setCustomer] = useState<SelectedCustomer | null>(null);

  const form = useForm<TicketFormValues>({
    resolver: zodResolver(ticketFormSchema),
    defaultValues: { type: "COMPLAINT", title: "", description: "", customerUserId: "" },
    mode: FORM_VALIDATION_MODE,
  });

  const create = useApiMutation({
    mutationFn: (values: TicketFormValues) =>
      crmTicketsApi.createTicket({
        type: values.type,
        title: values.title.trim(),
        description: values.description.trim(),
        subjectType: "customer",
        subjectId: values.customerUserId,
      }),
    invalidateKeys: [TICKETS_QUERY_KEY],
    successMessage: "Ticket created.",
    onSuccess: () => onClose(),
  });

  const submitTicket = form.handleSubmit((values) => create.mutate(values));

  return (
    <Modal open={open} onClose={onClose} title="New ticket">
      <Form {...form}>
        <form onSubmit={submitTicket} noValidate className="space-y-4">
          <FormField
            control={form.control}
            name="type"
            render={({ field }) => (
              <FormItem className="mt-0 space-y-1.5">
                <FormLabel className={LABEL_CLASS}>Type</FormLabel>
                <FormControl>
                  <Select {...field}>
                    {TICKET_TYPES.map((value) => (
                      <option key={value} value={value}>
                        {toPlainWords(value)}
                      </option>
                    ))}
                  </Select>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
              <FormItem className="mt-0 space-y-1.5">
                <FormLabel className={LABEL_CLASS}>Title</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem className="mt-0 space-y-1.5">
                <FormLabel className={LABEL_CLASS}>Description</FormLabel>
                <FormControl>
                  <textarea
                    rows={3}
                    className="w-full rounded-lg border border-border bg-background px-3.5 py-2 text-sm text-foreground"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="customerUserId"
            render={({ field }) => (
              <FormItem className="mt-0 space-y-1.5">
                <FormLabel htmlFor="ticket-customer" className={LABEL_CLASS}>
                  Customer
                </FormLabel>
                <CustomerSearchField
                  id="ticket-customer"
                  value={customer}
                  onChange={(selected) => {
                    setCustomer(selected);
                    field.onChange(selected?.userId ?? "");
                  }}
                />
                <FormMessage />
              </FormItem>
            )}
          />

          {create.isError && <FormBanner>{getErrorMessage(create.error)}</FormBanner>}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" isLoading={create.isPending}>
              Create ticket
            </Button>
          </div>
        </form>
      </Form>
    </Modal>
  );
};

const TICKETS_WRITE_PERMISSION = "tickets:write";
const CUSTOMERS_READ_PERMISSION = "customers:read";

export const TicketsPage = () => {
  const { organization, hasPermission, getBlockedReason } = useCrmPermissions();

  const [statusFilter, setStatusFilter] = useSearchFilter("status", TICKET_STATUS_FILTER);
  const [assigneeFilter, setAssigneeFilter] = useSearchFilter("assignee", rawTextFilter);
  const [dateFrom, setDateFrom] = useSearchFilter("from", rawTextFilter);
  const [dateTo, setDateTo] = useSearchFilter("to", rawTextFilter);
  const hasFilters = Boolean(statusFilter || assigneeFilter || dateFrom || dateTo);
  const { searchText, setSearchText, searchTerm } = useRecordSearch();

  const ticketScope = {
    q: searchTerm || undefined,
    ...toAssigneeParams(assigneeFilter),
    createdFrom: toDayRange(dateFrom, "start"),
    createdTo: toDayRange(dateTo, "end"),
  };
  const { data: statusCounts } = useTicketCounts(ticketScope);
  const statusFilterOptions = STATUS_FILTER_OPTIONS.map((option) => ({
    ...option,
    count: countForStatusFilter(statusCounts, option.value),
  }));

  const {
    data: ticketPages,
    isLoading,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteCursorPage(
    [...TICKETS_QUERY_KEY, statusFilter, assigneeFilter, dateFrom, dateTo, searchTerm],
    (cursor) =>
      crmTicketsApi.listTickets({ ...ticketScope, ...toStatusParams(statusFilter), cursor }),
  );
  const tickets = ticketPages?.pages.flatMap((page) => page.tickets) ?? [];

  const { isNewRecordModalOpen, openNewRecordModal, closeNewRecordModal } = useNewRecordModal();

  return (
    <div>
      {organization && (
        <PlanGateBanner advancedFeaturesEnabled={organization.advancedFeaturesEnabled} />
      )}

      <CrmPageHeader
        {...CRM_PAGE_TEXT.tickets}
        actions={
          <Button
            size="sm"
            disabledReason={getBlockedReason(TICKETS_WRITE_PERMISSION)}
            onClick={openNewRecordModal}
          >
            New ticket
          </Button>
        }
      />

      <RecordToolbar
        search={{
          value: searchText,
          onValueChange: setSearchText,
          label: "Search tickets",
          placeholder: hasPermission(CUSTOMERS_READ_PERMISSION)
            ? "Ticket title or customer name"
            : "Ticket title",
        }}
      >
        <RecordFilterChips
          label="Filter by status"
          options={statusFilterOptions}
          value={statusFilter}
          onChange={setStatusFilter}
        />
        <div className="flex flex-wrap items-center gap-2">
          <CrmMemberFilter
            label="Filter by assignee"
            allLabel="Everyone"
            unassignedLabel="No one yet"
            value={assigneeFilter}
            onChange={setAssigneeFilter}
          />
          <DateInput
            aria-label="From date"
            max={dateTo}
            value={dateFrom}
            onChange={(event) => setDateFrom(event.target.value)}
            className="w-40"
          />
          <DateInput
            aria-label="To date"
            min={dateFrom}
            value={dateTo}
            onChange={(event) => setDateTo(event.target.value)}
            className="w-40"
          />
        </div>
      </RecordToolbar>

      <RecordList
        label="Tickets"
        noun={TICKET_NOUN}
        records={tickets}
        isLoading={isLoading}
        errorMessage={error ? getErrorMessage(error) : null}
        onRetry={() => void refetch()}
        emptyMessage={
          hasFilters || searchTerm
            ? "No tickets match your filters."
            : "No tickets yet. When a customer has a problem, add it here so your team can follow it."
        }
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
        renderRecord={({ id, title, type, status, assigneeName, createdAt }) => (
          <RecordRow
            href={`/crm/support/${id}`}
            LinkComponent={brandPlatformComponents.LinkComponent}
            title={title}
            details={`${toPlainWords(type)} · ${assigneeName ?? "Unassigned"} · ${formatDate(createdAt)}`}
            trailing={<StatusBadge {...TICKET_STATUS_DESCRIPTION[status]} />}
          />
        )}
      />

      {hasPermission(TICKETS_WRITE_PERMISSION) && isNewRecordModalOpen && (
        <NewTicketModal open onClose={closeNewRecordModal} />
      )}
    </div>
  );
};
