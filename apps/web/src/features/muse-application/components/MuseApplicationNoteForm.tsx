"use client";

import { Button, FormBanner, Label, Textarea } from "@outfiqe/design-system";
import { MUSE_APPLICANT_NOTE_MAX_LENGTH } from "@outfiqe/utils";
import { type FormEvent, useState } from "react";

import type { MuseApplication } from "../api/museApplicationSchemas";
import { useUpdateMuseApplication } from "../hooks/useUpdateMuseApplication";
import { getMuseApplicationErrorMessage } from "../utils/museApplicationErrors";

type MuseApplicationNoteFormProps = {
  application: MuseApplication;
  onApplicationSent: () => void;
};

export const MuseApplicationNoteForm = ({
  application,
  onApplicationSent,
}: MuseApplicationNoteFormProps) => {
  const updateApplication = useUpdateMuseApplication();
  const [applicantNote, setApplicantNote] = useState(application.introduction);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const resendApplication = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    try {
      await updateApplication.mutateAsync({ introduction: applicantNote.trim() });
      onApplicationSent();
    } catch (updateError) {
      setErrorMessage(getMuseApplicationErrorMessage(updateError));
    }
  };

  return (
    <form
      onSubmit={(event) => void resendApplication(event)}
      className="space-y-4 rounded-2xl border border-border bg-card p-6"
    >
      {errorMessage && <FormBanner>{errorMessage}</FormBanner>}
      <div>
        <Label htmlFor="muse-applicant-note" className="normal-case tracking-normal">
          Anything you&apos;d like the team to know? (optional)
        </Label>
        <Textarea
          id="muse-applicant-note"
          value={applicantNote}
          maxLength={MUSE_APPLICANT_NOTE_MAX_LENGTH}
          onChange={(event) => setApplicantNote(event.target.value)}
          disabled={updateApplication.isPending}
        />
      </div>
      <Button type="submit" disabled={updateApplication.isPending}>
        {updateApplication.isPending ? "Sending…" : "Send updated application"}
      </Button>
    </form>
  );
};
