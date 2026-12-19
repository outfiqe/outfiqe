"use client";

import { Button } from "@outfiqe/design-system";
import {
  MUSE_SOCIAL_PLATFORM_LABELS,
  MUSE_STYLE_INTERESTS,
  normalizeMuseSocialProfile,
} from "@outfiqe/utils";

import { useFocusOnMount } from "@/shared/hooks/useFocusOnMount";

import {
  FORM_MODE,
  type FormMode,
  MUSE_APPLICATION_METHOD,
} from "../constants/museApplication.constants";
import type { MuseApplicationFormValues } from "../schemas/museApplicationForm.schema";

type MuseApplicationReviewStepProps = {
  mode: FormMode;
  values: MuseApplicationFormValues;
  photoUrls: string[];
  isSending: boolean;
  onEdit: () => void;
  onSend: () => void;
};

type SummaryRowProps = { term: string; description: string };

const SummaryRow = ({ term, description }: SummaryRowProps) => (
  <div className="py-3 sm:grid sm:grid-cols-3 sm:gap-4">
    <dt className="text-sm font-medium text-foreground">{term}</dt>
    <dd className="mt-1 whitespace-pre-line text-sm text-muted-foreground sm:col-span-2 sm:mt-0">
      {description}
    </dd>
  </div>
);

const labelStyleInterests = (styleInterests: MuseApplicationFormValues["styleInterests"]): string =>
  MUSE_STYLE_INTERESTS.filter(({ value }) => styleInterests.includes(value))
    .map(({ label }) => label)
    .join(", ");

export const MuseApplicationReviewStep = ({
  mode,
  values,
  photoUrls,
  isSending,
  onEdit,
  onSend,
}: MuseApplicationReviewStepProps) => {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  const isOutfitPhotosMethod = values.method === MUSE_APPLICATION_METHOD.OUTFIT_PHOTOS;
  const isOnPlatformMethod = values.method === MUSE_APPLICATION_METHOD.ON_PLATFORM;
  const hasSocialProfile = !isOutfitPhotosMethod && values.socialProfile !== "";
  const resolvedProfile = normalizeMuseSocialProfile(values.socialPlatform, values.socialProfile);
  const isCreating = mode === FORM_MODE.CREATE;

  return (
    <section aria-labelledby="muse-review-heading" className="space-y-4">
      <div>
        <h2
          id="muse-review-heading"
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-lg font-bold text-foreground outline-none"
        >
          Check your application
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Have a last look. You can go back and change anything.
        </p>
      </div>

      <dl className="divide-y divide-border rounded-lg border border-border px-4">
        {isOnPlatformMethod && (
          <SummaryRow term="Applying with" description="Your Outfiqe profile and looks" />
        )}
        {hasSocialProfile && (
          <SummaryRow
            term="Social profile"
            description={`${MUSE_SOCIAL_PLATFORM_LABELS[values.socialPlatform]}: ${resolvedProfile?.profileUrl ?? values.socialProfile}`}
          />
        )}
        {isOutfitPhotosMethod && (
          <div className="py-3">
            <dt className="text-sm font-medium text-foreground">Outfit photos</dt>
            <dd className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
              {photoUrls.map((photoUrl, photoIndex) => (
                <div
                  key={photoUrl}
                  role="img"
                  aria-label={`Outfit photo ${photoIndex + 1}`}
                  className="aspect-square rounded-lg border border-border bg-muted bg-cover bg-center"
                  style={{ backgroundImage: `url(${photoUrl})` }}
                />
              ))}
            </dd>
          </div>
        )}
        <SummaryRow term="About you" description={values.introduction} />
        <SummaryRow term="Why you want to be a muse" description={values.whyMuse} />
        <SummaryRow term="Your style" description={labelStyleInterests(values.styleInterests)} />
        {values.contentExperience !== "" && (
          <SummaryRow term="Experience" description={values.contentExperience} />
        )}
        {values.preferredChannel !== "" && (
          <SummaryRow term="Main channel" description={values.preferredChannel} />
        )}
        {isCreating && (
          <SummaryRow
            term="Marketing"
            description={
              values.marketingOptIn ? "Outfiqe may feature my approved content." : "Not opted in."
            }
          />
        )}
      </dl>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={onSend} isLoading={isSending}>
          {isCreating ? "Submit application" : "Send updated application"}
        </Button>
        <Button type="button" variant="outline" onClick={onEdit} disabled={isSending}>
          Edit
        </Button>
      </div>
    </section>
  );
};
