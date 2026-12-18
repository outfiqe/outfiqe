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
  Modal,
} from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { useForm } from "react-hook-form";

import { getErrorMessage } from "@/lib/errorMessages";
import { FORM_VALIDATION_MODE } from "@/lib/formValidation";

import { organizationsApi } from "../api/organizationsApi";
import {
  EMPTY_WORKSPACE_TRIAL_FORM,
  workspaceTrialFormSchema,
  type WorkspaceTrialFormValues,
} from "../schemas/workspaceTrialForm.schema";

const LABEL_CLASS = "text-xs font-normal text-muted-foreground";

type GiveTrialModalProps = {
  organizationId: string;
  organizationName: string;
  invalidateKeys: (readonly unknown[])[];
  onClose: () => void;
};

export const GiveTrialModal = ({
  organizationId,
  organizationName,
  invalidateKeys,
  onClose,
}: GiveTrialModalProps) => {
  const form = useForm<WorkspaceTrialFormValues>({
    resolver: zodResolver(workspaceTrialFormSchema),
    defaultValues: EMPTY_WORKSPACE_TRIAL_FORM,
    mode: FORM_VALIDATION_MODE,
  });

  const grantTrial = useApiMutation({
    mutationFn: ({ days, staffSeats }: WorkspaceTrialFormValues) =>
      organizationsApi.grantTrial(organizationId, {
        days: Number(days),
        staffSeats: Number(staffSeats),
      }),
    invalidateKeys: [...invalidateKeys],
    successMessage: `Free trial given to ${organizationName}.`,
    onSuccess: () => onClose(),
  });

  const submitTrial = form.handleSubmit((values) => grantTrial.mutate(values));

  return (
    <Modal open onClose={onClose} title={`Give ${organizationName} a free trial`}>
      <Form {...form}>
        <form onSubmit={submitTrial} noValidate className="space-y-4">
          <p className="text-sm text-muted-foreground">
            The premium CRM features unlock for this many days. A trial can only be given once, and
            the brand&apos;s owner is emailed.
          </p>
          <div className="flex flex-wrap items-start gap-3">
            <FormField
              control={form.control}
              name="days"
              render={({ field }) => (
                <FormItem className="mt-0 w-40 space-y-1.5">
                  <FormLabel className={LABEL_CLASS}>Trial length (days)</FormLabel>
                  <FormControl>
                    <Input inputMode="numeric" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="staffSeats"
              render={({ field }) => (
                <FormItem className="mt-0 w-40 space-y-1.5">
                  <FormLabel className={LABEL_CLASS}>Staff seats</FormLabel>
                  <FormControl>
                    <Input inputMode="numeric" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Staff seats are on top of the owner. When the trial ends, staff beyond the free seat are
            paused, never deleted.
          </p>

          {grantTrial.isError && <FormBanner>{getErrorMessage(grantTrial.error)}</FormBanner>}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" isLoading={grantTrial.isPending}>
              Give free trial
            </Button>
          </div>
        </form>
      </Form>
    </Modal>
  );
};
