import { Modal } from "@outfiqe/design-system";
import { Link } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";
import { useState } from "react";

import type { MuseApplicationDetail } from "../api/creatorsSchemas";
import {
  MUSE_APPLICATION_STATUS_DESCRIPTION,
  NOTHING,
} from "../constants/museApplication.constants";
import { MuseApplicationSection } from "./MuseApplicationSection";

const PHOTO_NUMBER_OFFSET = 1;

export const ApplicationPhotos = ({ detail }: { detail: MuseApplicationDetail }) => {
  const { images, reusedPhotos, applicant } = detail;
  const [zoomedImageId, setZoomedImageId] = useState<string | null>(null);
  const zoomedImage = images.find((image) => image.id === zoomedImageId);
  const zoomedPhotoNumber = images.findIndex((image) => image.id === zoomedImageId);

  return (
    <MuseApplicationSection title="Outfit photos">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {images.map((image, imageIndex) => {
          const reuse = reusedPhotos.find(({ imageId }) => imageId === image.id);
          const photoLabel = `Photo ${imageIndex + PHOTO_NUMBER_OFFSET} from ${applicant.name}`;

          return (
            <li key={image.id} className="space-y-1.5">
              <button
                type="button"
                onClick={() => setZoomedImageId(image.id)}
                aria-label={`Enlarge ${photoLabel}`}
                className="block w-full cursor-pointer overflow-hidden rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <img
                  src={image.url}
                  alt={photoLabel}
                  loading="lazy"
                  className="aspect-[4/5] w-full object-cover"
                />
              </button>
              {reuse && reuse.otherApplications.length > NOTHING && (
                <div className="rounded-md border border-destructive/25 bg-destructive/5 p-2 text-xs text-destructive">
                  <p className="flex items-center gap-1 font-medium">
                    <TriangleAlert className="size-3" aria-hidden />
                    Also used in
                  </p>
                  <ul className="mt-1 space-y-0.5">
                    {reuse.otherApplications.map((otherApplication) => (
                      <li key={otherApplication.id}>
                        <Link
                          to="/creators/$applicationId"
                          params={{ applicationId: otherApplication.id }}
                          className="underline underline-offset-2"
                        >
                          {otherApplication.applicantName} (
                          {MUSE_APPLICATION_STATUS_DESCRIPTION[otherApplication.status].label})
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <Modal
        open={zoomedImage !== undefined}
        onClose={() => setZoomedImageId(null)}
        title={`Photo ${zoomedPhotoNumber + PHOTO_NUMBER_OFFSET}`}
        className="sm:max-w-3xl"
      >
        {zoomedImage && (
          <img
            src={zoomedImage.url}
            alt={`Photo ${zoomedPhotoNumber + PHOTO_NUMBER_OFFSET} from ${applicant.name}, enlarged`}
            className="mx-auto max-h-[70vh] w-auto rounded-lg object-contain"
          />
        )}
      </Modal>
    </MuseApplicationSection>
  );
};
