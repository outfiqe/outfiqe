import { Badge } from "@outfiqe/design-system";
import { POST_LAYOUT_ASPECT } from "@outfiqe/utils";

import {
  LOOK_DISCOVERY_STATUS_LABEL,
  LOOK_DISCOVERY_STATUS_TONE,
} from "@/lib/lookDiscovery.constants";

import type { AdminLook } from "../api/contentBrowserSchemas";

type PostGridCardProps = {
  look: AdminLook;
  onClick: () => void;
};

export const PostGridCard = ({ look, onClick }: PostGridCardProps) => {
  const { imageUrl, layout, caption, discoveryStatus, creator } = look;

  return (
    <div>
      <button
        type="button"
        onClick={onClick}
        aria-label={caption ?? `Drop by @${creator.handle}`}
        className="relative block w-full cursor-pointer overflow-hidden rounded-2xl border border-border bg-muted bg-cover bg-center transition-colors hover:border-foreground/30"
        style={{
          aspectRatio: String(POST_LAYOUT_ASPECT[layout]),
          backgroundImage: `url(${imageUrl})`,
        }}
      >
        {creator.contentFlagCount > 0 && (
          <span className="absolute right-2 top-2 rounded-full bg-destructive px-2 py-0.5 text-[11px] font-semibold text-white">
            {creator.contentFlagCount}
          </span>
        )}
      </button>

      <p className="mt-2 truncate text-xs font-medium text-foreground">@{creator.handle}</p>
      {discoveryStatus !== "ELIGIBLE" && (
        <Badge showDot={false} tone={LOOK_DISCOVERY_STATUS_TONE[discoveryStatus]} className="mt-1">
          {LOOK_DISCOVERY_STATUS_LABEL[discoveryStatus]}
        </Badge>
      )}
      <p className="line-clamp-2 min-h-[2.25rem] text-[12.5px] leading-snug text-muted-foreground">
        {caption}
      </p>
    </div>
  );
};
