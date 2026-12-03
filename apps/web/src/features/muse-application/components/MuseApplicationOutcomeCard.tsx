import { Button } from "@outfiqe/design-system";
import Link from "next/link";
import type { ReactNode } from "react";

type MuseApplicationOutcomeCardProps = {
  title: string;
  children: ReactNode;
  actionHref?: string;
  actionLabel?: string;
};

export const MuseApplicationOutcomeCard = ({
  title,
  children,
  actionHref,
  actionLabel,
}: MuseApplicationOutcomeCardProps) => (
  <div className="rounded-2xl border border-border bg-card p-6">
    <h2 className="font-display text-xl font-bold text-foreground">{title}</h2>
    <div className="mt-2 space-y-2 text-sm text-muted-foreground">{children}</div>
    {actionHref && actionLabel && (
      <div className="mt-4">
        <Button asChild>
          <Link href={actionHref}>{actionLabel}</Link>
        </Button>
      </div>
    )}
  </div>
);
