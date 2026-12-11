"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Button,
  Checkbox,
  Form,
  FormBanner,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Select,
} from "@outfiqe/design-system";
import type { BrandVerificationView } from "@outfiqe/types";
import { useForm, useWatch } from "react-hook-form";

import { formatNepalDate } from "@/shared/lib/nepalFormatting";

import {
  BUSINESS_TYPE_LABELS,
  VERIFICATION_STATUS_LABELS,
} from "../constants/brandCompliance.constants";
import { useSaveVerification } from "../hooks/useBrandCompliance";
import {
  BUSINESS_TYPES,
  toVerificationDetails,
  toVerificationFormValues,
  type VerificationFormValues,
  verificationSchema,
} from "../schemas/verification.schema";
import { ComplianceSection } from "./ComplianceSection";
import { VerificationTextField, type VerificationTextFieldConfig } from "./VerificationTextField";

const REVIEWED_FIELDS: VerificationTextFieldConfig[] = [
  { name: "legalName", label: "Legal business name" },
  { name: "registrationNumber", label: "Registration number" },
  { name: "registrationAuthority", label: "Registered with" },
  { name: "panNumber", label: "PAN number" },
  { name: "registeredAddress", label: "Registered address", isMultiline: true },
  { name: "representativeName", label: "Representative name" },
  { name: "representativeRole", label: "Representative role" },
];

const ALWAYS_EDITABLE_FIELDS: VerificationTextFieldConfig[] = [
  { name: "representativePhone", label: "Representative phone" },
  { name: "representativeEmail", label: "Representative email" },
  { name: "complaintContact", label: "Complaint contact", isMultiline: true },
  { name: "returnTerms", label: "Your return terms", isMultiline: true },
];

type VerificationFormProps = {
  verification: BrandVerificationView | null;
  isReadOnly: boolean;
};

export const VerificationForm = ({ verification, isReadOnly }: VerificationFormProps) => {
  const isVerified = verification?.status === "VERIFIED";
  const areReviewedFieldsLocked = isReadOnly || isVerified;
  const saveVerification = useSaveVerification();
  const form = useForm<VerificationFormValues>({
    resolver: zodResolver(verificationSchema),
    defaultValues: toVerificationFormValues(verification),
  });
  const isVatRegistered = useWatch({ control: form.control, name: "isVatRegistered" });

  const submitVerification = form.handleSubmit((values) =>
    saveVerification.mutate(toVerificationDetails(values)),
  );

  return (
    <ComplianceSection title="Business verification">
      {verification && (
        <p className="mb-3 text-sm text-muted-foreground">
          Status:{" "}
          <span className="font-medium text-foreground">
            {VERIFICATION_STATUS_LABELS[verification.status]}
          </span>{" "}
          · sent {formatNepalDate(verification.submittedAt)}
        </p>
      )}
      {verification?.status === "REJECTED" && verification.rejectionReason && (
        <FormBanner>{verification.rejectionReason}</FormBanner>
      )}
      {isVerified && (
        <p className="mb-3 text-sm text-muted-foreground">
          Verified details are locked. You can still update the representative contact, complaint
          contact and return terms.
        </p>
      )}
      <Form {...form}>
        <form onSubmit={submitVerification} noValidate>
          {saveVerification.isError && <FormBanner>{saveVerification.error.message}</FormBanner>}
          {saveVerification.isSuccess && <FormBanner tone="success">Details saved.</FormBanner>}

          <FormField
            control={form.control}
            name="businessType"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Business type</FormLabel>
                <FormControl>
                  <Select {...field} disabled={areReviewedFieldsLocked}>
                    {BUSINESS_TYPES.map((businessType) => (
                      <option key={businessType} value={businessType}>
                        {BUSINESS_TYPE_LABELS[businessType]}
                      </option>
                    ))}
                  </Select>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {REVIEWED_FIELDS.map((config) => (
            <VerificationTextField
              key={config.name}
              {...config}
              isLocked={areReviewedFieldsLocked}
            />
          ))}
          <FormField
            control={form.control}
            name="isVatRegistered"
            render={({ field: { value, onChange, ...field } }) => (
              <FormItem>
                <div className="flex items-center gap-2.5">
                  <FormControl>
                    <Checkbox
                      {...field}
                      checked={value}
                      disabled={areReviewedFieldsLocked}
                      onChange={(event) => onChange(event.target.checked)}
                    />
                  </FormControl>
                  <FormLabel>The business is VAT registered</FormLabel>
                </div>
              </FormItem>
            )}
          />
          {isVatRegistered && (
            <VerificationTextField
              name="vatNumber"
              label="VAT number"
              isLocked={areReviewedFieldsLocked}
            />
          )}
          {ALWAYS_EDITABLE_FIELDS.map((config) => (
            <VerificationTextField key={config.name} {...config} isLocked={isReadOnly} />
          ))}

          {!isReadOnly && (
            <Button
              type="submit"
              size="sm"
              className="mt-4"
              disabled={saveVerification.isPending}
              isLoading={saveVerification.isPending}
            >
              {verification ? "Save details" : "Send for verification"}
            </Button>
          )}
        </form>
      </Form>
    </ComplianceSection>
  );
};
