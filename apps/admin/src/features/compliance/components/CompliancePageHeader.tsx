import type { ReactNode } from "react";

type CompliancePageHeaderProps = {
  title: string;
  children: ReactNode;
};

export const CompliancePageHeader = ({ title, children }: CompliancePageHeaderProps) => (
  <div>
    <h1 className="font-display text-2xl font-bold text-foreground">{title}</h1>
    <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{children}</p>
  </div>
);
