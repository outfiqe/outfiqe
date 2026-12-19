import { Avatar, Badge } from "@outfiqe/design-system";
import { formatDate, formatDateTime } from "@outfiqe/utils";

import type { MuseApplicationDetail } from "../api/creatorsSchemas";
import { MUSE_APPLICATION_METHOD_LABEL } from "../constants/museApplication.constants";
import { MuseApplicationStatusBadge } from "./MuseApplicationStatusBadge";

export const MuseApplicationHeader = ({ detail }: { detail: MuseApplicationDetail }) => {
  const { applicant, status, method, submittedAt } = detail;

  return (
    <header className="flex flex-wrap items-start gap-4">
      <Avatar name={applicant.name} imageUrl={applicant.avatarUrl} size="lg" />
      <div className="min-w-0 flex-1 space-y-1">
        <h1 className="font-display text-2xl font-bold text-foreground">{applicant.name}</h1>
        <p className="text-sm text-muted-foreground">
          @{applicant.handle} · {applicant.email} · Joined {formatDate(applicant.createdAt)}
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <MuseApplicationStatusBadge status={status} />
          <Badge tone={applicant.emailVerified ? "success" : "negative"} showDot={false}>
            {applicant.emailVerified ? "Email verified" : "Email not verified"}
          </Badge>
          <Badge tone="neutral" showDot={false}>
            {MUSE_APPLICATION_METHOD_LABEL[method]}
          </Badge>
          <span className="text-xs text-muted-foreground">
            Submitted {formatDateTime(submittedAt)}
          </span>
        </div>
      </div>
    </header>
  );
};
