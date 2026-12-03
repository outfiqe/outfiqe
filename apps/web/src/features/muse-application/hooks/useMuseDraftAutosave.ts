"use client";

import { useEffect } from "react";
import type { UseFormReturn } from "react-hook-form";

import { MUSE_DRAFT_AUTOSAVE_DELAY_MS } from "../constants/museApplication.constants";
import type { MuseApplicationFormValues } from "../schemas/museApplicationForm.schema";
import { buildMuseDraft, type MuseDraftPhoto, saveMuseDraft } from "../utils/museDraft";

type UseMuseDraftAutosaveOptions = {
  userId: string;
  form: UseFormReturn<MuseApplicationFormValues>;
  uploadedPhotos: MuseDraftPhoto[];
  isEnabled: boolean;
};

export const useMuseDraftAutosave = ({
  userId,
  form,
  uploadedPhotos,
  isEnabled,
}: UseMuseDraftAutosaveOptions) => {
  useEffect(() => {
    if (!isEnabled) return;

    let pendingSave: ReturnType<typeof setTimeout> | undefined;
    const scheduleSave = () => {
      clearTimeout(pendingSave);
      pendingSave = setTimeout(
        () => saveMuseDraft(userId, buildMuseDraft(form.getValues(), uploadedPhotos)),
        MUSE_DRAFT_AUTOSAVE_DELAY_MS,
      );
    };

    scheduleSave();
    const subscription = form.watch(scheduleSave);
    return () => {
      clearTimeout(pendingSave);
      subscription.unsubscribe();
    };
  }, [userId, form, uploadedPhotos, isEnabled]);
};
