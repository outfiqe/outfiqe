import { type ReactNode, useId } from "react";

type PrivacySectionProps = { title: string; description?: string; children: ReactNode };

export const PrivacySection = ({ title, description, children }: PrivacySectionProps) => {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="mt-8">
      <h2 id={headingId} className="text-sm font-semibold text-foreground">
        {title}
      </h2>
      {description && <p className="mt-1 text-[13px] text-muted-foreground">{description}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
};
