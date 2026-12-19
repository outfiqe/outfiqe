"use client";

import { Button, FormBanner } from "@outfiqe/design-system";
import { MUSE_SOCIAL_PLATFORM_LABELS } from "@outfiqe/utils";
import { useState } from "react";

import type { MuseApplication } from "../api/museApplicationSchemas";
import { MUSE_APPLICATION_METHOD } from "../constants/museApplication.constants";
import { formatMuseDate } from "../utils/museApplicationDates";
import { WithdrawApplicationModal } from "./WithdrawApplicationModal";

type MuseApplicationStatusCardProps = {
  application: MuseApplication;
  hasJustSentApplication: boolean;
};

const SENT_CONFIRMATION_MESSAGE = "Application sent. We'll email you once it's reviewed.";

export const MuseApplicationStatusCard = ({
  application,
  hasJustSentApplication,
}: MuseApplicationStatusCardProps) => {
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);
  const { method, socialPlatform, socialProfileUrl, images, submittedAt, introduction } =
    application;
  const isOutfitPhotosMethod = method === MUSE_APPLICATION_METHOD.OUTFIT_PHOTOS;

  return (
    <div className="space-y-4">
      {hasJustSentApplication && (
        <FormBanner tone="success" className="mb-0">
          {SENT_CONFIRMATION_MESSAGE}
        </FormBanner>
      )}

      <div className="rounded-2xl border border-border bg-card p-6">
        <h2 className="font-display text-xl font-bold text-foreground">
          We&apos;re reviewing your application
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Sent on {formatMuseDate(submittedAt)}. We&apos;ll email you once it&apos;s reviewed.
        </p>

        <div className="mt-4 text-sm text-foreground">
          {method === MUSE_APPLICATION_METHOD.ON_PLATFORM && (
            <p>Applied with your Outfiqe profile and looks.</p>
          )}
          {introduction !== "" && (
            <p className="mt-2 whitespace-pre-line">
              <span className="text-muted-foreground">Your note: </span>
              {introduction}
            </p>
          )}
          {socialProfileUrl && socialPlatform && (
            <p>
              Social profile ({MUSE_SOCIAL_PLATFORM_LABELS[socialPlatform]}):{" "}
              <a
                href={socialProfileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium underline underline-offset-2"
              >
                {socialProfileUrl}
              </a>
            </p>
          )}
          {isOutfitPhotosMethod && (
            <>
              <p>Outfit photos ({images.length})</p>
              <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
                {images.map(({ id, url }, photoIndex) => (
                  <li
                    key={id}
                    className="aspect-square overflow-hidden rounded-lg border border-border bg-muted"
                  >
                    <div
                      role="img"
                      aria-label={`Outfit photo ${photoIndex + 1}`}
                      className="size-full bg-cover bg-center"
                      style={{ backgroundImage: `url(${url})` }}
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div className="mt-6">
          <Button variant="outline" onClick={() => setIsWithdrawModalOpen(true)}>
            Withdraw application
          </Button>
        </div>
      </div>

      <WithdrawApplicationModal
        open={isWithdrawModalOpen}
        onClose={() => setIsWithdrawModalOpen(false)}
      />
    </div>
  );
};
