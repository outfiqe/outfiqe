import { Badge } from "@outfiqe/design-system";

import type { MuseApplicationStatusValue } from "../api/creatorsSchemas";
import {
  MUSE_APPLICATION_STATUS_LABEL,
  MUSE_APPLICATION_STATUS_TONE,
} from "../constants/museApplication.constants";

export const MuseApplicationStatusBadge = ({ status }: { status: MuseApplicationStatusValue }) => (
  <Badge tone={MUSE_APPLICATION_STATUS_TONE[status]} showDot={false}>
    {MUSE_APPLICATION_STATUS_LABEL[status]}
  </Badge>
);
