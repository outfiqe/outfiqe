"use client";

import { Button, Modal } from "@outfiqe/design-system";

import { MUSE_TERMS_PATH, MUSE_TERMS_SUMMARY_POINTS } from "../constants/museApplication.constants";

type MuseTermsModalProps = {
  open: boolean;
  onClose: () => void;
};

export const MuseTermsModal = ({ open, onClose }: MuseTermsModalProps) => (
  <Modal
    open={open}
    onClose={onClose}
    title="Outfiqe muse terms"
    description="A short summary. The full terms are what you accept."
    footer={
      <div className="flex w-full justify-end gap-2">
        <Button asChild variant="outline">
          <a href={MUSE_TERMS_PATH} target="_blank" rel="noopener noreferrer">
            Read the full terms
          </a>
        </Button>
        <Button onClick={onClose}>Close</Button>
      </div>
    }
  >
    <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
      {MUSE_TERMS_SUMMARY_POINTS.map((summaryPoint) => (
        <li key={summaryPoint}>{summaryPoint}</li>
      ))}
    </ul>
  </Modal>
);
