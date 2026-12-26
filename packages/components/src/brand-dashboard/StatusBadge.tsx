import { Badge } from "@outfiqe/design-system";

import type { StatusDescription } from "./brandDashboard.types";

export const StatusBadge = ({ label, tone }: StatusDescription) => (
  <Badge tone={tone} showDot={false}>
    {label}
  </Badge>
);
