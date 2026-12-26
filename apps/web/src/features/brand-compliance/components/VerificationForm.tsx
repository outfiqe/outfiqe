"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Badge,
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
import type { ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";

import { formatNepalDate } from "@/shared/lib/nepalFormatting";

import {
  BUSINESS_TYPE_LABELS,
  COMPLIANCE_SECTION_ANCHOR,
  VERIFICATION_STATUS_BADGE_TONES,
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

const BUSINESS_FIELDS: VerificationTextFieldConfig[] = [
  { name: "legalName", label: "Legal business name", autoComplete: "organization" },
  { name: "registrationNumber", label: "Registration number" },
  { name: "registrationAuthority", label: "Registered with" },
  { name: "panNumber", label: "PAN number" },
  { name: "registeredAddress", label: "Registered address", isMultiline: true },
];

const REPRESENTATIVE_IDENTITY_FIELDS: VerificationTextFieldConfig[] = [
  { name: "representativeName", label: "Full name", autoComplete: "name" },
  { name: "representativeRole", label: "Role in the business", autoComplete: "organization-title" },
];

const REPRESENTATIVE_CONTACT_FIELDS: VerificationTextFieldConfig[] = [
  { name: "representativePhone", label: "Phone", inputType: "tel", autoComplete: "tel" },
  { name: "representativeEmail", label: "Email", inputType: "email", autoComplete: "email" },
];

const CUSTOMER_TERMS_FIELDS: VerificationTextFieldConfig[] = [
  { name: "complaintContact", label: "Complaint contact", isMultiline: true },
  { name: "returnTerms", label: "Your return terms", isMultiline: true },
];

const FieldGroup = ({
  legend,
  hint,
  children,
}: {
  legend: string;
  hint?: string;
  children: ReactNode;
}) => (
  <fieldset className="mt-6 border-t border-border pt-5 first-of-type:mt-0 first-of-type:border-t-0 first-of-type:pt-0">
    <legend className="float-left w-full text-sm font-medium text-foreground">{legend}</legend>
    {hint && <p className="clear-left pt-1 text-sm text-muted-foreground">{hint}</p>}
    <div className="clear-left grid gap-4 pt-4 sm:grid-cols-2">{children}</div>
  </fieldset>
);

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
    <ComplianceSection
      anchorId={COMPLIANCE_SECTION_ANCHOR.BUSINESS_DETAILS}
      title="Business verification"
      description={
        verification
          ? `Sent ${formatNepalDate(verification.submittedAt)}. Our team checks these against your registration.`
          : "Tell us who you are as a business. Our team checks these against your registration."
      }
      status={
        verification && (
          <Badge tone={VERIFICATION_STATUS_BADGE_TONES[verification.status]}>
            {VERIFICATION_STATUS_LABELS[verification.status]}
          </Badge>
        )
      }
    >
      {verification?.status === "REJECTED" && verification.rejectionReason && (
        <FormBanner>{verification.rejectionReason}</FormBanner>
      )}
      {isVerified && (
        <p className="mb-4 text-sm text-muted-foreground">
          Verified details are locked. You can still update the representative contact, complaint
          contact and return terms.
        </p>
      )}
      <Form {...form}>
        <form onSubmit={submitVerification} noValidate>
          {saveVerification.isError && <FormBanner>{saveVerification.error.message}</FormBanner>}
          {saveVerification.isSuccess && <FormBanner tone="success">Details saved.</FormBanner>}

          <FieldGroup legend="Business">
            <FormField
              control={form.control}
              name="businessType"
              render={({ field }) => (
                <FormItem className="mt-0 sm:col-span-2">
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
            {BUSINESS_FIELDS.map((config) => (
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
                <FormItem className="mt-0 flex items-center sm:col-span-2">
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
          </FieldGroup>

          <FieldGroup
            legend="Representative"
            hint="The person who acts for the business and who we contact about compliance."
          >
            {REPRESENTATIVE_IDENTITY_FIELDS.map((config) => (
              <VerificationTextField
                key={config.name}
                {...config}
                isLocked={areReviewedFieldsLocked}
              />
            ))}
            {REPRESENTATIVE_CONTACT_FIELDS.map((config) => (
              <VerificationTextField key={config.name} {...config} isLocked={isReadOnly} />
            ))}
          </FieldGroup>

          <FieldGroup
            legend="For your customers"
            hint="Shown to shoppers who need to reach you or return an order."
          >
            {CUSTOMER_TERMS_FIELDS.map((config) => (
              <VerificationTextField key={config.name} {...config} isLocked={isReadOnly} />
            ))}
          </FieldGroup>

          {!isReadOnly && (
            <div className="mt-6 flex justify-end border-t border-border pt-5">
              <Button
                type="submit"
                disabled={saveVerification.isPending}
                isLoading={saveVerification.isPending}
              >
                {verification ? "Save details" : "Send for verification"}
              </Button>
            </div>
          )}
        </form>
      </Form>
    </ComplianceSection>
  );
};
