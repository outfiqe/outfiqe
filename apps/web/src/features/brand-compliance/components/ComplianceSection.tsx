import { type ReactNode, useId } from "react";

export const ComplianceSection = ({ title, children }: { title: string; children: ReactNode }) => {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="mt-8">
      <h2 id={headingId} className="text-sm font-semibold text-foreground">
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
};
