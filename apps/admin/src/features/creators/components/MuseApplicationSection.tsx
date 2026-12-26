import type { ReactNode } from "react";

type MuseApplicationSectionProps = {
  title: string;
  description?: string;
  children: ReactNode;
};

export const MuseApplicationSection = ({
  title,
  description,
  children,
}: MuseApplicationSectionProps) => (
  <section className="space-y-3 rounded-xl border border-border bg-card p-4">
    <div>
      <h2 className="font-display text-base font-bold text-foreground">{title}</h2>
      {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
    </div>
    {children}
  </section>
);
