import { Button } from "@outfiqe/design-system";
import { ExternalLink } from "lucide-react";

import type { MuseApplicationDetail } from "../api/creatorsSchemas";
import { MuseApplicationSection } from "./MuseApplicationSection";

const WEB_URL = import.meta.env.VITE_WEB_URL ?? "http://localhost:3000";

export const OutfiqeProfileCard = ({
  applicant,
}: {
  applicant: MuseApplicationDetail["applicant"];
}) => (
  <MuseApplicationSection
    title="Outfiqe profile"
    description="Judge this application by their looks, followers and activity on Outfiqe."
  >
    <Button asChild variant="outline">
      <a href={`${WEB_URL}/creator/${applicant.handle}`} target="_blank" rel="noopener noreferrer">
        Open @{applicant.handle}
        <ExternalLink className="size-4" aria-hidden />
      </a>
    </Button>
  </MuseApplicationSection>
);
