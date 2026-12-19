"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Form, FormBanner, SegmentedControl } from "@outfiqe/design-system";
import { type FormEvent, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import type { MuseApplication } from "../api/museApplicationSchemas";
import {
  APPLIED_WITH_LABEL,
  FORM_MODE,
  FORM_PHASE,
  type FormMode,
  type FormPhase,
  METHOD_OPTIONS,
  MUSE_APPLICATION_METHOD,
  type MuseApplicationMethodValue,
} from "../constants/museApplication.constants";
import { useMuseDraftAutosave } from "../hooks/useMuseDraftAutosave";
import { useMusePhotoUploads } from "../hooks/useMusePhotoUploads";
import { useSubmitMuseApplication } from "../hooks/useSubmitMuseApplication";
import { useUpdateMuseApplication } from "../hooks/useUpdateMuseApplication";
import {
  hasEnoughOutfitPhotos,
  MUSE_APPLICATION_FORM_SCHEMA_BY_MODE,
  type MuseApplicationFormValues,
  OUTFIT_PHOTO_COUNT_MESSAGE,
} from "../schemas/museApplicationForm.schema";
import {
  doesErrorNeedFormFix,
  getMuseApplicationErrorMessage,
} from "../utils/museApplicationErrors";
import {
  buildCreateMuseApplicationBody,
  buildInitialFormValues,
  buildUpdateMuseApplicationBody,
  EMPTY_MUSE_APPLICATION_FORM_VALUES,
} from "../utils/museApplicationPayload";
import { clearMuseDraft, loadMuseDraft } from "../utils/museDraft";
import { AboutYouFields } from "./AboutYouFields";
import { ConsentFields } from "./ConsentFields";
import { MuseApplicationReviewStep } from "./MuseApplicationReviewStep";
import { OutfitPhotosField } from "./OutfitPhotosField";
import { SocialProfileFields } from "./SocialProfileFields";

type MuseApplicationApplicant = { id: string; name: string; email: string };

type MuseApplicationFormProps = {
  mode: FormMode;
  applicant: MuseApplicationApplicant;
  application?: MuseApplication;
  allowedMethods: readonly MuseApplicationMethodValue[];
  onApplicationSent: () => void;
};

const SINGLE_METHOD_COUNT = 1;
const PHOTOS_STILL_UPLOADING_MESSAGE = "Wait for your photos to finish uploading.";
const MISSING_APPLICATION_MESSAGE = "We couldn't load your application. Please refresh the page.";

export const MuseApplicationForm = ({
  mode,
  applicant,
  application,
  allowedMethods,
  onApplicationSent,
}: MuseApplicationFormProps) => {
  const isCreating = mode === FORM_MODE.CREATE;
  const [restoredDraft] = useState(() => (isCreating ? loadMuseDraft(applicant.id) : null));
  const [phase, setPhase] = useState<FormPhase>(FORM_PHASE.FILLING_IN);
  const [hasTriedToContinue, setHasTriedToContinue] = useState(false);
  const [submitErrorMessage, setSubmitErrorMessage] = useState<string | null>(null);
  const [isDraftRestoredNoticeVisible, setIsDraftRestoredNoticeVisible] = useState(
    restoredDraft !== null,
  );

  const submitApplication = useSubmitMuseApplication();
  const updateApplication = useUpdateMuseApplication();
  const isSending = submitApplication.isPending || updateApplication.isPending;

  const photoUploads = useMusePhotoUploads(restoredDraft?.photos ?? []);
  const { uploadedAssetIds, hasUploadingPhotos, draftPhotos } = photoUploads;

  const form = useForm<MuseApplicationFormValues>({
    resolver: zodResolver(MUSE_APPLICATION_FORM_SCHEMA_BY_MODE[mode]),
    defaultValues: buildInitialFormValues(application, restoredDraft, allowedMethods),
    mode: "onTouched",
  });

  const [method, keepsExistingPhotos] = useWatch({
    control: form.control,
    name: ["method", "keepsExistingPhotos"],
  });
  const isOutfitPhotosMethod = method === MUSE_APPLICATION_METHOD.OUTFIT_PHOTOS;
  const methodOptions = METHOD_OPTIONS.filter(({ value }) => allowedMethods.includes(value));
  const needsNewPhotos = isOutfitPhotosMethod && !keepsExistingPhotos;

  useMuseDraftAutosave({
    userId: applicant.id,
    form,
    uploadedPhotos: draftPhotos,
    isEnabled: isCreating && !submitApplication.isSuccess,
  });

  const findPhotoProblem = (): string | null => {
    if (!needsNewPhotos) return null;
    if (hasUploadingPhotos) return PHOTOS_STILL_UPLOADING_MESSAGE;
    return hasEnoughOutfitPhotos(uploadedAssetIds.length) ? null : OUTFIT_PHOTO_COUNT_MESSAGE;
  };
  const photoProblem = findPhotoProblem();
  const visiblePhotoProblem = hasTriedToContinue ? photoProblem : null;

  const existingPhotoUrls = application?.images.map(({ url }) => url) ?? [];
  const reviewPhotoUrls = keepsExistingPhotos
    ? existingPhotoUrls
    : photoUploads.uploadedPhotos.map(({ previewUrl }) => previewUrl);

  const continueToReview = form.handleSubmit(() => {
    if (photoProblem) return;
    setSubmitErrorMessage(null);
    setPhase(FORM_PHASE.REVIEWING);
  });

  const reviewApplication = (event: FormEvent<HTMLFormElement>) => {
    setHasTriedToContinue(true);
    return continueToReview(event);
  };

  const sendApplication = async () => {
    setSubmitErrorMessage(null);
    const values = form.getValues();
    try {
      if (isCreating) {
        await submitApplication.mutateAsync(
          buildCreateMuseApplicationBody(values, uploadedAssetIds),
        );
      } else {
        await updateApplication.mutateAsync(
          buildUpdateMuseApplicationBody(values, uploadedAssetIds),
        );
      }
      clearMuseDraft(applicant.id);
      onApplicationSent();
    } catch (sendError) {
      setSubmitErrorMessage(getMuseApplicationErrorMessage(sendError));
      if (doesErrorNeedFormFix(sendError)) setPhase(FORM_PHASE.FILLING_IN);
    }
  };

  const clearDraft = () => {
    clearMuseDraft(applicant.id);
    form.reset(EMPTY_MUSE_APPLICATION_FORM_VALUES);
    photoUploads.resetPhotos();
    setIsDraftRestoredNoticeVisible(false);
    setHasTriedToContinue(false);
  };

  const changeMethod = (nextMethod: MuseApplicationMethodValue) =>
    form.setValue("method", nextMethod, { shouldDirty: true });

  if (!isCreating && !application) {
    return <FormBanner>{MISSING_APPLICATION_MESSAGE}</FormBanner>;
  }

  return (
    <div className="space-y-6">
      {submitErrorMessage && <FormBanner>{submitErrorMessage}</FormBanner>}

      <Form {...form}>
        {phase === FORM_PHASE.REVIEWING ? (
          <MuseApplicationReviewStep
            mode={mode}
            values={form.getValues()}
            photoUrls={reviewPhotoUrls}
            isSending={isSending}
            onEdit={() => setPhase(FORM_PHASE.FILLING_IN)}
            onSend={() => void sendApplication()}
          />
        ) : (
          <form onSubmit={reviewApplication} noValidate className="space-y-8">
            <p className="text-sm text-muted-foreground">
              Applying as {applicant.name} ({applicant.email})
            </p>

            {isDraftRestoredNoticeVisible && (
              <FormBanner
                tone="neutral"
                className="mb-0"
                onDismiss={() => setIsDraftRestoredNoticeVisible(false)}
              >
                We restored the answers you started earlier on this device.
              </FormBanner>
            )}

            {isCreating && methodOptions.length > SINGLE_METHOD_COUNT && (
              <SegmentedControl
                legend="Apply with"
                options={methodOptions}
                value={method}
                onChange={changeMethod}
              />
            )}
            {!isCreating && (
              <p className="text-sm text-muted-foreground">
                You applied with {APPLIED_WITH_LABEL[method]}. This can&apos;t be changed.
              </p>
            )}

            {isOutfitPhotosMethod ? (
              <OutfitPhotosField
                photoUploads={photoUploads}
                existingPhotoUrls={existingPhotoUrls}
                isKeepingExistingPhotos={keepsExistingPhotos}
                onKeepExistingPhotosChange={(isKeeping) =>
                  form.setValue("keepsExistingPhotos", isKeeping)
                }
                errorMessage={visiblePhotoProblem}
              />
            ) : (
              <SocialProfileFields isOptional={method === MUSE_APPLICATION_METHOD.ON_PLATFORM} />
            )}

            <AboutYouFields />

            {isCreating && <ConsentFields />}

            <div className="flex flex-wrap items-center gap-4">
              <Button type="submit">Review your application</Button>
              {isCreating && (
                <Button type="button" variant="link" onClick={clearDraft}>
                  Clear draft
                </Button>
              )}
            </div>
          </form>
        )}
      </Form>
    </div>
  );
};
