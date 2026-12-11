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
  Select,
  Skeleton,
} from "@outfiqe/design-system";
import { useForm } from "react-hook-form";

import { PRIVATE_ANALYTICS_CLASS_NAME } from "@/features/analytics/constants/analytics.constants";
import { getErrorMessage } from "@/shared/lib/errorMessages";

import {
  type ClosurePayoutDetailsInput,
  closurePayoutDetailsSchema,
} from "../api/closurePayoutDetailsSchemas";
import { useClosurePayoutBanks } from "../hooks/useClosurePayoutBanks";
import type { useSubmitClosurePayoutDetails } from "../hooks/useSubmitClosurePayoutDetails";

type ClosurePayoutDetailsFormProps = {
  submission: ReturnType<typeof useSubmitClosurePayoutDetails>;
};

export const ClosurePayoutDetailsForm = ({ submission }: ClosurePayoutDetailsFormProps) => {
  const banks = useClosurePayoutBanks();

  const form = useForm<ClosurePayoutDetailsInput>({
    resolver: zodResolver(closurePayoutDetailsSchema),
    defaultValues: {
      bankId: "",
      accountName: "",
      accountNumber: "",
      confirmAccountNumber: "",
      branchName: "",
    },
    mode: "onBlur",
  });

  const submitDetails = form.handleSubmit((details) => submission.mutate(details));

  return (
    <Form {...form}>
      <form onSubmit={submitDetails} noValidate className={PRIVATE_ANALYTICS_CLASS_NAME}>
        {submission.isError && (
          <FormBanner className="mb-4">{getErrorMessage(submission.error)}</FormBanner>
        )}

        <FormField
          control={form.control}
          name="bankId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Bank</FormLabel>
              <FormControl>
                {banks.isPending ? (
                  <Skeleton className="h-11 w-full rounded-lg" />
                ) : (
                  <Select {...field} disabled={banks.isError}>
                    <option value="">Select a bank</option>
                    {banks.data?.map((bank) => (
                      <option key={bank.id} value={bank.id}>
                        {bank.name} ({bank.code})
                      </option>
                    ))}
                  </Select>
                )}
              </FormControl>
              {banks.isError && (
                <p role="alert" className="mt-1.5 text-sm text-destructive">
                  We couldn&apos;t load the list of banks.{" "}
                  <button type="button" className="underline" onClick={() => banks.refetch()}>
                    Try again
                  </button>
                </p>
              )}
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="accountName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Account holder name</FormLabel>
              <FormControl>
                <Input autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="accountNumber"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Account number</FormLabel>
              <FormControl>
                <Input inputMode="numeric" autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="confirmAccountNumber"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Confirm account number</FormLabel>
              <FormControl>
                <Input inputMode="numeric" autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="branchName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Branch</FormLabel>
              <FormControl>
                <Input autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button type="submit" className="mt-6 w-full" isLoading={submission.isPending}>
          Send bank details
        </Button>
      </form>
    </Form>
  );
};
