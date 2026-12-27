import { StatusBadge } from "@outfiqe/components";

import type { MuseApplicationStatusValue } from "../api/creatorsSchemas";
import { MUSE_APPLICATION_STATUS_DESCRIPTION } from "../constants/museApplication.constants";

export const MuseApplicationStatusBadge = ({ status }: { status: MuseApplicationStatusValue }) => (
  <StatusBadge {...MUSE_APPLICATION_STATUS_DESCRIPTION[status]} />
);
