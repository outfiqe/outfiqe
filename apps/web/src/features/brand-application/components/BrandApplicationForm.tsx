"use client";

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
} from "@outfiqe/design-system";
import { useForm } from "react-hook-form";

import { LocationPicker } from "@/features/locations";
import { SignupAgreementField } from "@/features/policies/components/SignupAgreementField";
import { useSignupAgreement } from "@/features/policies/hooks/useSignupAgreement";
import { useDelayedPending } from "@/shared/hooks/useDelayedPending";

import { useSubmitBrandApplication } from "../hooks/useSubmitBrandApplication";
import {
  type BrandApplicationInput,
  brandApplicationSchema,
} from "../schemas/brandApplication.schema";
import { getBrandApplicationErrorMessage } from "../utils/errors";
import { BrandApplicationSuccess } from "./BrandApplicationSuccess";
import { ProductionField } from "./ProductionField";

export const BrandApplicationForm = () => {
  const submit = useSubmitBrandApplication();
  const showPending = useDelayedPending(submit.isPending);
  const agreement = useSignupAgreement();

  const form = useForm<BrandApplicationInput>({
    resolver: zodResolver(brandApplicationSchema),
    defaultValues: {
      brandName: "",
      contactName: "",
      email: "",
      phone: "",
      instagram: "",
      makesOwnPieces: "MAKES",
      location: undefined,
    },
    mode: "onBlur",
  });

  const onSubmit = form.handleSubmit(async (values) => {
    if (!agreement.confirmAcceptance()) return;
    const { acceptedPolicyVersionIds } = agreement;
    try {
      await submit.mutateAsync({ ...values, acceptedPolicyVersionIds });
    } catch {
      agreement.refreshDocuments();
    }
  });

  if (submit.isSuccess) return <BrandApplicationSuccess />;

  return (
    <div className="rounded-2xl bg-muted p-6 sm:p-10">
      <h3 className="font-display text-xl font-bold text-foreground">Apply to list</h3>
      <p className="mt-1.5 text-sm text-muted-foreground">
        We review every brand by hand. Expect a reply within a week.
      </p>

      {submit.isError && (
        <FormBanner>{getBrandApplicationErrorMessage(submit.error.code)}</FormBanner>
      )}

      <Form {...form}>
        <form onSubmit={onSubmit} noValidate className="mt-6 max-w-xl space-y-4">
          <FormField
            control={form.control}
            name="brandName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Brand name</FormLabel>
                <FormControl>
                  <Input placeholder="Kastha Studio" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="contactName"
              render={({ field }) => (
                <FormItem className="mt-0">
                  <FormLabel>Your name</FormLabel>
                  <FormControl>
                    <Input placeholder="Anjesh Shrestha" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem className="mt-0">
                  <FormLabel>Email address</FormLabel>
                  <FormControl>
                    <Input type="email" placeholder="you@example.com" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="phone"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Phone or WhatsApp</FormLabel>
                <FormControl>
                  <Input placeholder="98XXXXXXXX" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="instagram"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Instagram or TikTok</FormLabel>
                <FormControl>
                  <Input placeholder="@kasthastudio" {...field} />
                </FormControl>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  This is where we&apos;ll look at your work.
                </p>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="location"
            render={({ field: { ref, name, value, onChange, onBlur } }) => (
              <FormItem>
                <FormControl>
                  <LocationPicker
                    limitsToDeliverablePlaces={false}
                    ref={ref}
                    name={name}
                    value={value ?? null}
                    onChange={onChange}
                    onBlur={onBlur}
                  />
                </FormControl>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Optional. Where you pack your orders. It tells us if Outfiqe riders can collect
                  from you.
                </p>
                <FormMessage />
              </FormItem>
            )}
          />

          <ProductionField control={form.control} />

          <SignupAgreementField agreement={agreement} />

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <Button type="submit" disabled={submit.isPending} isLoading={showPending}>
              Send application
            </Button>
            <span className="text-xs text-muted-foreground">No fee to be listed.</span>
          </div>
        </form>
      </Form>
    </div>
  );
};
