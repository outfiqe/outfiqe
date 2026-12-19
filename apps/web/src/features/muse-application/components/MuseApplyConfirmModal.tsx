"use client";

import { Button, Checkbox, FormBanner, Label, Modal, Textarea } from "@outfiqe/design-system";
import { MUSE_APPLICANT_NOTE_MAX_LENGTH, MUSE_TERMS_VERSION } from "@outfiqe/utils";
import { useState } from "react";

import { MUSE_TERMS_PATH } from "../constants/museApplication.constants";
import { useSubmitMuseApplication } from "../hooks/useSubmitMuseApplication";
import { getMuseApplicationErrorMessage } from "../utils/museApplicationErrors";

type MuseApplyConfirmModalProps = {
  open: boolean;
  onClose: () => void;
  onApplicationSent?: () => void;
};

export const MuseApplyConfirmModal = ({
  open,
  onClose,
  onApplicationSent,
}: MuseApplyConfirmModalProps) => {
  const submitApplication = useSubmitMuseApplication();
  const [applicantNote, setApplicantNote] = useState("");
  const [hasAcceptedTerms, setHasAcceptedTerms] = useState(false);
  const [wantsMarketing, setWantsMarketing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const sendApplication = async () => {
    if (!hasAcceptedTerms) return;
    setErrorMessage(null);
    try {
      await submitApplication.mutateAsync({
        introduction: applicantNote.trim(),
        termsVersion: MUSE_TERMS_VERSION,
        acceptsTerms: true,
        marketingOptIn: wantsMarketing,
      });
      onApplicationSent?.();
      onClose();
    } catch (submitError) {
      setErrorMessage(getMuseApplicationErrorMessage(submitError));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Apply to become a muse"
      description="Our team will look at your Outfiqe profile and looks. There's nothing else to fill in."
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={submitApplication.isPending}>
            Cancel
          </Button>
          <Button
            onClick={() => void sendApplication()}
            disabled={!hasAcceptedTerms || submitApplication.isPending}
          >
            {submitApplication.isPending ? "Sending…" : "Send application"}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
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
            disabled={submitApplication.isPending}
          />
        </div>

        <div className="flex items-start gap-3">
          <Checkbox
            id="muse-accepts-terms"
            checked={hasAcceptedTerms}
            onChange={(event) => setHasAcceptedTerms(event.target.checked)}
            disabled={submitApplication.isPending}
            className="mt-0.5"
          />
          <Label
            htmlFor="muse-accepts-terms"
            className="mb-0 text-sm font-normal normal-case tracking-normal text-foreground"
          >
            I accept the{" "}
            <a
              href={MUSE_TERMS_PATH}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium underline underline-offset-2"
            >
              Outfiqe muse terms
            </a>{" "}
            and agree that Outfiqe may review my profile and activity to decide on this application.
          </Label>
        </div>

        <div className="flex items-start gap-3">
          <Checkbox
            id="muse-marketing-opt-in"
            checked={wantsMarketing}
            onChange={(event) => setWantsMarketing(event.target.checked)}
            disabled={submitApplication.isPending}
            className="mt-0.5"
          />
          <Label
            htmlFor="muse-marketing-opt-in"
            className="mb-0 text-sm font-normal normal-case tracking-normal text-foreground"
          >
            <span className="font-semibold">Get first pick of brand campaigns.</span> Send me early
            access to paid collabs, styling tips that grow my earnings, and payout news. Unsubscribe
            anytime.
          </Label>
        </div>
      </div>
    </Modal>
  );
};
