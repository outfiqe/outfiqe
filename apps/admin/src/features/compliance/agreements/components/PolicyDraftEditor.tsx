import { zodResolver } from "@hookform/resolvers/zod";
import {
  Button,
  Checkbox,
  ConfirmModal,
  Form,
  FormBanner,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Textarea,
} from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import type { PolicyDocumentType } from "@outfiqe/types";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { getErrorMessage } from "@/lib/errorMessages";
import { FORM_VALIDATION_MODE } from "@/lib/formValidation";

import { agreementsApi } from "../api/agreementsApi";
import {
  POLICY_BODY_MAX_LENGTH,
  POLICY_CHANGE_SUMMARY_MAX_LENGTH,
  POLICY_TITLE_MAX_LENGTH,
  policyDraftFormSchema,
  type PolicyDraftFormValues,
  type PolicyVersion,
} from "../api/agreementsSchemas";
import { AGREEMENTS_KEY, versionDetailKey } from "../constants/agreement.constants";
import { PolicyPreview } from "./PolicyPreview";
import { PublishVersionModal } from "./PublishVersionModal";

type PolicyDraftEditorProps = {
  documentType: PolicyDocumentType;
  draft: PolicyVersion | null;
  startingValues: PolicyDraftFormValues;
  onClose: () => void;
};

type EditorDialog = "publish" | "delete" | null;

export const PolicyDraftEditor = ({
  documentType,
  draft,
  startingValues,
  onClose,
}: PolicyDraftEditorProps) => {
  const [dialog, setDialog] = useState<EditorDialog>(null);
  const form = useForm<PolicyDraftFormValues>({
    resolver: zodResolver(policyDraftFormSchema),
    defaultValues: startingValues,
    mode: FORM_VALIDATION_MODE,
  });
  const body = useWatch({ control: form.control, name: "body" });
  const { isDirty } = form.formState;
  const queryClient = useQueryClient();

  const save = useApiMutation({
    successMessage: "Draft saved.",
    invalidateKeys: [[...AGREEMENTS_KEY]],
    mutationFn: async (values: PolicyDraftFormValues) => {
      const savedDraft = draft
        ? await agreementsApi.updateDraft(draft.id, values)
        : await agreementsApi.createDraft(documentType, values);
      queryClient.setQueryData(versionDetailKey(savedDraft.id), savedDraft);
      return savedDraft;
    },
    onSuccess: (_saved, values) => form.reset(values),
  });
  const remove = useApiMutation({
    successMessage: "Draft deleted.",
    invalidateKeys: [[...AGREEMENTS_KEY]],
    mutationFn: (versionId: string) => agreementsApi.deleteDraft(versionId),
    onSuccess: onClose,
  });
  const publish = useApiMutation({
    successMessage: "Version published.",
    invalidateKeys: [[...AGREEMENTS_KEY]],
    mutationFn: ({ versionId, effectiveAt }: { versionId: string; effectiveAt?: string }) =>
      agreementsApi.publish(versionId, effectiveAt),
    onSuccess: onClose,
  });

  const saveDraft = form.handleSubmit((values) => save.mutate(values));
  const closeDialog = () => {
    publish.reset();
    remove.reset();
    setDialog(null);
  };

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-4">
      <h2 className="font-display text-lg font-bold text-foreground">
        {draft ? `Draft version ${draft.versionNumber}` : "New draft"}
      </h2>

      <div className="grid gap-6 lg:grid-cols-2">
        <Form {...form}>
          <form className="space-y-4" noValidate onSubmit={saveDraft}>
            {save.isError && <FormBanner>{getErrorMessage(save.error)}</FormBanner>}

            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem className="mt-0 space-y-1.5">
                  <FormLabel>Title</FormLabel>
                  <FormControl>
                    <Input maxLength={POLICY_TITLE_MAX_LENGTH} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="body"
              render={({ field }) => (
                <FormItem className="mt-0 space-y-1.5">
                  <FormLabel>Document text</FormLabel>
                  <FormControl>
                    <Textarea className="min-h-80" maxLength={POLICY_BODY_MAX_LENGTH} {...field} />
                  </FormControl>
                  <p className="text-xs text-muted-foreground">
                    Start a line with &quot;## &quot; for a heading or &quot;- &quot; for a bullet.
                    Leave a blank line between paragraphs.
                  </p>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="changeSummary"
              render={({ field }) => (
                <FormItem className="mt-0 space-y-1.5">
                  <FormLabel>What changed (optional)</FormLabel>
                  <FormControl>
                    <Textarea maxLength={POLICY_CHANGE_SUMMARY_MAX_LENGTH} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="requiresReacceptance"
              render={({ field: { value, onChange, ...field } }) => (
                <FormItem className="mt-0 flex items-center gap-2">
                  <FormControl>
                    <Checkbox
                      checked={value}
                      onChange={(event) => onChange(event.target.checked)}
                      {...field}
                    />
                  </FormControl>
                  <FormLabel>Ask people to accept again</FormLabel>
                </FormItem>
              )}
            />

            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                isLoading={save.isPending}
                disabled={Boolean(draft) && !isDirty}
              >
                Save draft
              </Button>
              {draft && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isDirty}
                    onClick={() => setDialog("publish")}
                  >
                    Publish
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setDialog("delete")}>
                    Delete draft
                  </Button>
                </>
              )}
              <Button type="button" variant="ghost" onClick={onClose}>
                Close editor
              </Button>
            </div>
            {draft && isDirty && (
              <p className="text-xs text-muted-foreground">Save the draft before publishing.</p>
            )}
          </form>
        </Form>

        <section aria-label="Preview" className="min-w-0 rounded-lg border border-border p-4">
          <p className="mb-3 text-xs font-semibold uppercase text-muted-foreground">Preview</p>
          <PolicyPreview body={body} />
        </section>
      </div>

      {dialog === "publish" && draft && (
        <PublishVersionModal
          documentType={documentType}
          versionNumber={draft.versionNumber}
          requiresReacceptance={draft.requiresReacceptance}
          isPending={publish.isPending}
          errorMessage={publish.isError ? getErrorMessage(publish.error) : null}
          onConfirm={(effectiveAt) => publish.mutate({ versionId: draft.id, effectiveAt })}
          onCancel={closeDialog}
        />
      )}
      {dialog === "delete" && draft && (
        <ConfirmModal
          open
          destructive
          title="Delete this draft?"
          description="The draft text is removed. Published versions stay as they are."
          confirmLabel="Delete"
          isPending={remove.isPending}
          onConfirm={() => remove.mutate(draft.id)}
          onCancel={closeDialog}
        >
          {remove.isError && <FormBanner>{getErrorMessage(remove.error)}</FormBanner>}
        </ConfirmModal>
      )}
    </section>
  );
};
