import { Badge } from "@outfiqe/design-system";

import type { StatusDescription } from "./recordList.types";

export const StatusBadge = ({ label, tone }: StatusDescription) => (
  <Badge tone={tone} showDot={false}>
    {label}
  </Badge>
);
