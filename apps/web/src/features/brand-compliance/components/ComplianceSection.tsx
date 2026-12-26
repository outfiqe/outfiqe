import { type ReactNode, useId } from "react";

type ComplianceSectionProps = {
  title: string;
  description?: ReactNode;
  status?: ReactNode;
  anchorId?: string;
  children: ReactNode;
};

export const ComplianceSection = ({
  title,
  description,
  status,
  anchorId,
  children,
}: ComplianceSectionProps) => {
  const headingId = useId();

  return (
    <section
      id={anchorId}
      aria-labelledby={headingId}
      className="mt-6 scroll-mt-24 rounded-2xl border border-border bg-card p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={headingId} className="text-base font-semibold text-foreground">
            {title}
          </h2>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
        {status}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
};
