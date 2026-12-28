import { RecordFilterChips, RecordList, RecordToolbar } from "@outfiqe/components";
import { Button, ConfirmModal, FormBanner, Table, type TableColumn } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { TableSkeleton } from "@/components/TableSkeleton";
import { getErrorMessage } from "@/lib/errorMessages";
import { rawTextFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { CrmMemberFilter } from "../../components/CrmMemberFilter";
import { CrmPageHeader } from "../../components/CrmPageHeader";
import { CrmPagination } from "../../components/CrmPagination";
import { CrmTermHint } from "../../components/CrmTermHint";
import { CsvExportButton } from "../../components/CsvExportButton";
import { CONTACT_TABLE_HEADERS, CRM_PAGE_TEXT } from "../../constants/crmPageContent";
import { CRM_TERMS } from "../../constants/crmTerms";
import { useCrmCsvExport } from "../../hooks/useCrmCsvExport";
import { useCrmListFilters } from "../../hooks/useCrmListFilters";
import { useCrmPermissions } from "../../hooks/useCrmPermissions";
import { useNewRecordModal } from "../../hooks/useNewRecordModal";
import { formatDate, toPlainWords } from "../../utils/format.utils";
import { crmContactsApi } from "../api/contactsApi";
import { type Contact, contactLifecycleStageSchema } from "../api/contactsSchemas";
import { STAGE_LABELS } from "../constants/contactLabels";
import { CONTACTS_QUERY_KEY } from "../constants/contactQueryKeys";
import { ContactFormModal } from "./ContactFormModal";

const CONTACTS_WRITE_PERMISSION = "contacts:write";
const CONTACTS_DELETE_PERMISSION = "contacts:delete";
const PAGE_SIZE = 25;
const CONTACT_NOUN = { singular: "contact", plural: "contacts" };
const STAGE_FILTER_OPTIONS = [
  { value: "", label: "All" },
  ...contactLifecycleStageSchema.options.map((stage) => ({
    value: stage,
    label: STAGE_LABELS[stage] ?? toPlainWords(stage),
  })),
];
const EXPORT_FILE_NAME = "contacts.csv";
const EXPORT_FAILURE_MESSAGE = "Couldn't export your contacts. Try narrowing your filters.";

const toContactColumns = (
  askToDelete: (contact: Contact) => void,
  deleteBlockedReason: string | undefined,
): TableColumn<Contact>[] => [
  {
    key: "name",
    header: "Name",
    render: ({ id, name, email }) => (
      <>
        <Link
          to="/crm/contacts/$contactId"
          params={{ contactId: id }}
          className="cursor-pointer font-semibold text-primary-strong underline"
        >
          {name}
        </Link>
        {email && <span className="ml-2 text-muted-foreground">{email}</span>}
      </>
    ),
  },
  { key: "company", header: "Company", render: ({ company }) => company ?? "—" },
  {
    key: "stage",
    header: <CrmTermHint term="Stage" tip={CRM_TERMS.contactStage} />,
    render: ({ lifecycleStage }) => STAGE_LABELS[lifecycleStage],
  },
  { key: "owner", header: "Owner", render: ({ ownerName }) => ownerName ?? "Unassigned" },
  { key: "added", header: "Added", render: ({ createdAt }) => formatDate(createdAt) },
  {
    key: "actions",
    header: "",
    align: "right",
    render: (contact) => (
      <Button
        size="sm"
        variant="ghost"
        className="text-destructive"
        disabledReason={deleteBlockedReason}
        onClick={(event) => {
          event.stopPropagation();
          askToDelete(contact);
        }}
      >
        Delete
      </Button>
    ),
  },
];

export const ContactsPage = () => {
  const navigate = useNavigate();
  const { hasPermission, getBlockedReason } = useCrmPermissions();
  const { searchText, changeSearchText, search, page, goToPage, changeFilter } =
    useCrmListFilters();
  const [stageFilter] = useSearchFilter("stage", rawTextFilter);
  const [ownerFilter] = useSearchFilter("owner", rawTextFilter);
  const { isNewRecordModalOpen, openNewRecordModal, closeNewRecordModal } = useNewRecordModal();
  const [contactToDelete, setContactToDelete] = useState<Contact | null>(null);

  const contactFilters = {
    q: search,
    lifecycleStage: contactLifecycleStageSchema.safeParse(stageFilter).data,
    ownerMembershipId: ownerFilter || undefined,
  };

  const {
    data: contactPage,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: [...CONTACTS_QUERY_KEY, contactFilters, page],
    queryFn: () => crmContactsApi.listContacts({ ...contactFilters, page, pageSize: PAGE_SIZE }),
  });

  const remove = useApiMutation({
    mutationFn: (contactId: string) => crmContactsApi.deleteContact(contactId),
    invalidateKeys: [CONTACTS_QUERY_KEY],
    successMessage: "Contact deleted.",
    onSuccess: () => setContactToDelete(null),
  });

  const { exportCsv, isExporting } = useCrmCsvExport(
    () => crmContactsApi.exportContacts(contactFilters),
    EXPORT_FILE_NAME,
    EXPORT_FAILURE_MESSAGE,
  );

  return (
    <div>
      <CrmPageHeader
        {...CRM_PAGE_TEXT.contacts}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <CsvExportButton isExporting={isExporting} onExport={() => void exportCsv()} />
            <Button
              size="sm"
              disabledReason={getBlockedReason(CONTACTS_WRITE_PERMISSION)}
              onClick={openNewRecordModal}
            >
              New contact
            </Button>
          </div>
        }
      />

      <RecordToolbar
        search={{
          value: searchText,
          onValueChange: changeSearchText,
          label: "Search contacts",
          placeholder: "Search contacts",
        }}
      >
        <RecordFilterChips
          label="Filter by lifecycle stage"
          options={STAGE_FILTER_OPTIONS}
          value={stageFilter}
          onChange={(stage) => changeFilter({ stage: stage || undefined })}
        />
        <CrmMemberFilter
          label="Filter by owner"
          allLabel="All owners"
          value={ownerFilter}
          onChange={(owner) => changeFilter({ owner: owner || undefined })}
        />
      </RecordToolbar>

      {remove.isError && <FormBanner>{getErrorMessage(remove.error)}</FormBanner>}

      <RecordList
        label="Contacts"
        noun={CONTACT_NOUN}
        records={contactPage?.items ?? []}
        totalCount={contactPage?.total}
        isLoading={isLoading}
        loadingPlaceholder={<TableSkeleton headers={CONTACT_TABLE_HEADERS} />}
        errorMessage={error ? getErrorMessage(error) : null}
        onRetry={() => void refetch()}
        emptyMessage={
          search || stageFilter || ownerFilter
            ? "No contacts match your filters."
            : "No contacts yet. Add the first person you work with, like a buyer or a supplier."
        }
        renderRecords={(contacts) => (
          <Table
            caption="Contacts"
            columns={toContactColumns(
              setContactToDelete,
              getBlockedReason(CONTACTS_DELETE_PERMISSION),
            )}
            rows={contacts}
            rowKey={({ id }) => id}
            onRowClick={({ id }) =>
              void navigate({ to: "/crm/contacts/$contactId", params: { contactId: id } })
            }
          />
        )}
      />
      {contactPage && contactPage.items.length > 0 && (
        <CrmPagination page={page} hasMore={contactPage.hasMore} onPageChange={goToPage} />
      )}

      {hasPermission(CONTACTS_WRITE_PERMISSION) && isNewRecordModalOpen && (
        <ContactFormModal open onClose={closeNewRecordModal} contact={null} />
      )}

      <ConfirmModal
        open={contactToDelete !== null}
        title="Delete this contact?"
        description={`${contactToDelete?.name ?? "This contact"}, their notes and their tasks will be removed for your whole team. This can't be undone.`}
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        destructive
        isPending={remove.isPending}
        onConfirm={() => {
          if (contactToDelete) remove.mutate(contactToDelete.id);
        }}
        onCancel={() => setContactToDelete(null)}
      />
    </div>
  );
};
