"use client";

import { Button } from "@outfiqe/design-system";
import { MUSE_APPLICATION_PHOTO_RETENTION_DAYS } from "@outfiqe/utils";
import { useState } from "react";

import { ConsentCheckbox } from "./ConsentCheckbox";
import { MuseTermsModal } from "./MuseTermsModal";

export const ConsentFields = () => {
  const [isTermsModalOpen, setIsTermsModalOpen] = useState(false);

  return (
    <section aria-labelledby="muse-consent-heading" className="space-y-4">
      <h2 id="muse-consent-heading" className="font-display text-lg font-bold text-foreground">
        Before you send it
      </h2>

      <div>
        <ConsentCheckbox name="acceptsTerms" label="I accept the Outfiqe muse terms.">
          <Button
            type="button"
            variant="link"
            size="sm"
            className="ml-7 h-auto px-0"
            onClick={() => setIsTermsModalOpen(true)}
          >
            Read the muse terms
          </Button>
        </ConsentCheckbox>
        <ConsentCheckbox
          name="confirmsAccuracy"
          label="Everything I've written in this application is true."
        />
        <ConsentCheckbox
          name="confirmsContentRights"
          label="I have the right to use the photos and the content I'm sharing, and they show me."
        />
        <ConsentCheckbox
          name="consentsToReview"
          label="I agree that Outfiqe may review this application and process my details to decide on it."
        />
      </div>

      <div className="rounded-lg border border-dashed border-border p-4">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Optional
        </p>
        <ConsentCheckbox
          name="marketingOptIn"
          label="Outfiqe may feature my approved content in its marketing outside the app, such as ads and social posts."
        />
        <p className="mt-2 text-xs text-muted-foreground">
          You can still become a muse if you leave this unticked.
        </p>
      </div>

      <p className="text-xs text-muted-foreground">
        We collect your answers and photos only to review your application. If an application is
        rejected or withdrawn, we delete its photos after {MUSE_APPLICATION_PHOTO_RETENTION_DAYS}{" "}
        days.
      </p>

      <MuseTermsModal open={isTermsModalOpen} onClose={() => setIsTermsModalOpen(false)} />
    </section>
  );
};
