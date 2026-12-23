type SizeChartWarningsProps = {
  warnings: string[];
};

export const SizeChartWarnings = ({ warnings }: SizeChartWarningsProps) => (
  <ul aria-live="polite" className="space-y-1 text-xs text-foreground">
    {warnings.map((warning) => (
      <li key={warning} className="rounded-lg bg-muted p-3">
        {warning}
      </li>
    ))}
  </ul>
);
