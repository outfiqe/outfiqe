"use client";

import { Button } from "@outfiqe/design-system";
import { useState } from "react";

import { MuseApplyConfirmModal } from "./MuseApplyConfirmModal";

type MuseApplyActionProps = {
  onApplicationSent?: () => void;
};

export const MuseApplyAction = ({ onApplicationSent }: MuseApplyActionProps) => {
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  return (
    <>
      <Button type="button" size="lg" onClick={() => setIsConfirmOpen(true)}>
        Apply to become a muse
      </Button>
      <MuseApplyConfirmModal
        open={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        onApplicationSent={onApplicationSent}
      />
    </>
  );
};
