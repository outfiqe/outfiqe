import { zodResolver } from "@hookform/resolvers/zod";
import { RecordList, RecordToolbar } from "@outfiqe/components";
import {
  Button,
  Form,
  FormBanner,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
} from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { useForm } from "react-hook-form";

import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { ApiClientError } from "@/lib/apiClient";
import { getErrorMessage } from "@/lib/errorMessages";
import { FORM_VALIDATION_MODE } from "@/lib/formValidation";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { useRecordSearch } from "@/lib/useRecordSearch";

import { organizationsApi } from "../api/organizationsApi";
import {
  BRAND_HAS_NO_OWNER_ERROR_CODE,
  ORGANIZATIONS_QUERY_KEY,
} from "../constants/organizations.constants";
import {
  EMPTY_ORGANIZATION_FORM,
  organizationFormSchema,
  type OrganizationFormValues,
} from "../schemas/organizationForm.schema";
import { BusinessOwnerField } from "./BusinessOwnerField";
import { OrganizationCard } from "./OrganizationCard";

const ORGANIZATION_NOUN = { singular: "organization", plural: "organizations" };

const toSuggestionErrorMessage = (error: unknown): string =>
  error instanceof ApiClientError && error.code === BRAND_HAS_NO_OWNER_ERROR_CODE
    ? "This business has no owner account yet, so its organization can't be created. Ask the business to finish setting up their account first."
    : getErrorMessage(error);

export const OrganizationsPage = () => {
  const { canUse } = usePlatformPermissions();
  const canCreateOrganizations = canUse(PLATFORM_MANAGE_PERMISSION.ORGANIZATIONS);
  const { searchText, setSearchText, searchTerm } = useRecordSearch();
  const {
    data: organizationPages,
    isLoading,
    error,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: [...ORGANIZATIONS_QUERY_KEY, "list", searchTerm],
    queryFn: ({ pageParam }) => organizationsApi.list(searchTerm, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
  const organizations = organizationPages?.pages.flatMap((page) => page.organizations) ?? [];

  const form = useForm<OrganizationFormValues>({
    resolver: zodResolver(organizationFormSchema),
    defaultValues: EMPTY_ORGANIZATION_FORM,
    mode: FORM_VALIDATION_MODE,
  });
  const pickedBrand = form.watch("brand");
  const pickedBrandId = pickedBrand?.id ?? null;

  const {
    data: suggestion,
    isFetching: isSuggesting,
    error: suggestionError,
  } = useQuery({
    queryKey: ["organization-suggestion", pickedBrandId],
    queryFn: () => organizationsApi.suggestFromBrand(pickedBrandId ?? ""),
    enabled: pickedBrandId !== null,
  });

  const suggestedSubdomain = suggestion?.suggestedSubdomain;
  useEffect(() => {
    if (suggestedSubdomain === undefined) return;
    if (form.getFieldState("subdomain").isDirty) return;
    form.setValue("subdomain", suggestedSubdomain, { shouldValidate: true });
  }, [suggestedSubdomain, form]);

  const create = useApiMutation({
    mutationFn: (values: OrganizationFormValues) => {
      if (!suggestion) throw new Error("No business selected yet.");
      return organizationsApi.create({
        name: suggestion.brandName,
        subdomain: values.subdomain,
        targetOwnerUserId: suggestion.ownerUserId,
        linkedBrandId: suggestion.brandId,
      });
    },
    invalidateKeys: [ORGANIZATIONS_QUERY_KEY],
    successMessage: "Organization created.",
    onSuccess: () => form.reset(EMPTY_ORGANIZATION_FORM),
  });

  const submitOrganization = form.handleSubmit((values) => create.mutate(values));

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-foreground">Organizations</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Each organization is a fully independent CRM tenant — its own members, roles, and data. Pick
        a business already on Outfiqe; they become the new organization&apos;s owner once they
        accept.
      </p>

      {canCreateOrganizations && (
        <Form {...form}>
          <form
            onSubmit={submitOrganization}
            noValidate
            className="mt-5 flex flex-wrap items-start gap-3 rounded-xl border border-border bg-card p-4"
          >
            <FormField
              control={form.control}
              name="brand"
              render={({ field }) => (
                <FormItem className="mt-0">
                  <BusinessOwnerField
                    selectedBrandId={field.value?.id ?? null}
                    selectedBrandName={field.value?.name ?? ""}
                    onSelect={(brand) => {
                      field.onChange(brand ? { id: brand.id, name: brand.name } : null);
                      form.resetField("subdomain");
                    }}
                  />
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="subdomain"
              render={({ field }) => (
                <FormItem className="mt-0 w-48 space-y-1.5">
                  <FormLabel className="text-xs font-normal text-muted-foreground">
                    Subdomain
                  </FormLabel>
                  <FormControl>
                    <Input
                      disabled={!pickedBrandId || isSuggesting}
                      {...field}
                      onChange={(event) => field.onChange(event.target.value.toLowerCase())}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button
              type="submit"
              disabled={isSuggesting || (pickedBrandId !== null && !suggestion)}
              isLoading={create.isPending}
              className="mt-[22px]"
            >
              Create organization
            </Button>
          </form>
        </Form>
      )}

      {pickedBrandId && suggestionError && (
        <FormBanner className="mt-3">{toSuggestionErrorMessage(suggestionError)}</FormBanner>
      )}

      {suggestion && suggestion.existingOrganizationForBrand && (
        <FormBanner tone="neutral" className="mt-3">
          This business is already linked to the organization &ldquo;
          {suggestion.existingOrganizationForBrand.name}&rdquo;. Creating another will fail — link a
          different business instead.
        </FormBanner>
      )}

      {suggestion && suggestion.ownerExistingOrganizations.length > 0 && (
        <FormBanner tone="neutral" className="mt-3">
          {suggestion.ownerName} already owns:{" "}
          {suggestion.ownerExistingOrganizations
            .map((organization) => organization.name)
            .join(", ")}
        </FormBanner>
      )}

      {create.isError && <FormBanner className="mt-3">{getErrorMessage(create.error)}</FormBanner>}

      <div className="mt-6">
        <RecordToolbar
          search={{
            value: searchText,
            onValueChange: setSearchText,
            label: "Search organizations",
            placeholder: "Search by name or subdomain",
          }}
        />
        <RecordList
          label="Organizations"
          noun={ORGANIZATION_NOUN}
          records={organizations}
          isLoading={isLoading}
          errorMessage={error ? getErrorMessage(error) : null}
          onRetry={() => void refetch()}
          emptyMessage={
            searchTerm ? `No organizations match "${searchTerm}".` : "No organizations yet."
          }
          hasMore={hasNextPage}
          isLoadingMore={isFetchingNextPage}
          onLoadMore={() => void fetchNextPage()}
          renderRecord={(organization) => <OrganizationCard organization={organization} />}
        />
      </div>
    </div>
  );
};
