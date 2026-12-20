import { Info } from "lucide-react";

import { cn } from "@/shared/lib/cn";

import type { DiscoveryStatus } from "../../feed/api/exploreFeedSchemas";
import { DISCOVERY_STATUS_NOTE } from "../constants/discoveryStatusNotes";

type DiscoveryStatusNoteProps = {
  discoveryStatus: DiscoveryStatus | null | undefined;
  className?: string;
};

export const DiscoveryStatusNote = ({ discoveryStatus, className }: DiscoveryStatusNoteProps) => {
  if (!discoveryStatus || discoveryStatus === "ELIGIBLE") return null;

  return (
    <p
      className={cn(
        "flex items-start gap-1.5 text-[11.5px] leading-snug text-muted-foreground",
        className,
      )}
    >
      <Info aria-hidden className="mt-px size-3.5 shrink-0" />
      <span>{DISCOVERY_STATUS_NOTE[discoveryStatus]}</span>
    </p>
  );
};
