import { zodResolver } from "@hookform/resolvers/zod";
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
  Skeleton,
} from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import type { PlatformBusinessDetailField, PlatformBusinessDetails } from "@outfiqe/types";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";

import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { getErrorMessage } from "@/lib/errorMessages";
import { FORM_VALIDATION_MODE } from "@/lib/formValidation";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";

import { CompliancePageHeader } from "../../components/CompliancePageHeader";
import { LoadError } from "../../components/LoadError";
import { COMPLIANCE_QUERY_ROOT } from "../../constants/compliance.constants";
import { businessDetailsApi } from "../api/businessDetailsApi";
import {
  businessDetailsFormSchema,
  type BusinessDetailsFormValues,
} from "../api/businessDetailsSchemas";

const BUSINESS_DETAILS_KEY = [COMPLIANCE_QUERY_ROOT, "business-details"] as const;

const FIELDS: { name: PlatformBusinessDetailField; label: string }[] = [
  { name: "legalName", label: "Legal name" },
  { name: "registeredAddress", label: "Registered address" },
  { name: "registrationNumber", label: "Registration number" },
  { name: "registrationAuthority", label: "Registration authority" },
  { name: "panOrVatNumber", label: "PAN or VAT number" },
  { name: "ecommerceListingNumber", label: "E-commerce listing number" },
  { name: "contactEmail", label: "Contact email" },
  { name: "contactPhone", label: "Contact phone" },
  { name: "grievanceOfficerName", label: "Grievance officer name" },
  { name: "grievanceOfficerEmail", label: "Grievance officer email" },
  { name: "grievanceOfficerPhone", label: "Grievance officer phone" },
  { name: "grievanceOfficerAddress", label: "Grievance officer address" },
];

const toFormValues = (details: PlatformBusinessDetails): BusinessDetailsFormValues => ({
  legalName: details.legalName ?? "",
  registeredAddress: details.registeredAddress ?? "",
  registrationNumber: details.registrationNumber ?? "",
  registrationAuthority: details.registrationAuthority ?? "",
  panOrVatNumber: details.panOrVatNumber ?? "",
  ecommerceListingNumber: details.ecommerceListingNumber ?? "",
  contactEmail: details.contactEmail ?? "",
  contactPhone: details.contactPhone ?? "",
  grievanceOfficerName: details.grievanceOfficerName ?? "",
  grievanceOfficerEmail: details.grievanceOfficerEmail ?? "",
  grievanceOfficerPhone: details.grievanceOfficerPhone ?? "",
  grievanceOfficerAddress: details.grievanceOfficerAddress ?? "",
});

const BusinessDetailsForm = ({ details }: { details: PlatformBusinessDetails }) => {
  const { canUse } = usePlatformPermissions();
  const canManage = canUse(PLATFORM_MANAGE_PERMISSION.COMPLIANCE);
  const form = useForm<BusinessDetailsFormValues>({
    resolver: zodResolver(businessDetailsFormSchema),
    defaultValues: toFormValues(details),
    mode: FORM_VALIDATION_MODE,
  });

  const save = useApiMutation({
    successMessage: "Business details saved.",
    invalidateKeys: [[...BUSINESS_DETAILS_KEY]],
    mutationFn: businessDetailsApi.save,
    onSuccess: (savedDetails) => form.reset(toFormValues(savedDetails)),
  });

  const saveDetails = form.handleSubmit((values) => save.mutate(values));

  return (
    <Form {...form}>
      <form className="max-w-xl space-y-4" noValidate onSubmit={saveDetails}>
        {save.isError && <FormBanner>{getErrorMessage(save.error)}</FormBanner>}
        {FIELDS.map(({ name, label }) => (
          <FormField
            key={name}
            control={form.control}
            name={name}
            render={({ field }) => (
              <FormItem className="mt-0 space-y-1.5">
                <FormLabel>{label}</FormLabel>
                <FormControl>
                  <Input readOnly={!canManage} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        ))}
        {canManage && (
          <Button type="submit" isLoading={save.isPending}>
            Save details
          </Button>
        )}
      </form>
    </Form>
  );
};

export const BusinessDetailsPage = () => {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: BUSINESS_DETAILS_KEY,
    queryFn: businessDetailsApi.get,
  });

  return (
    <div className="space-y-5">
      <CompliancePageHeader title="Business details">
        Filled details are shown to visitors and on order receipts. Empty ones are left out.
      </CompliancePageHeader>

      {isLoading && (
        <div className="max-w-xl space-y-4" role="status" aria-label="Loading">
          {FIELDS.map(({ name }) => (
            <Skeleton key={name} className="h-14 w-full" />
          ))}
        </div>
      )}
      {isError && !data && (
        <LoadError message="Couldn't load the business details." onRetry={() => void refetch()} />
      )}
      {data && <BusinessDetailsForm details={data} />}
    </div>
  );
};
