import { CLOSURE_EXPLANATION_COPY } from "../constants/closureExplanation";
import { DownloadDataButton } from "./DownloadDataButton";

type ClosureExplanationProps = { isMoneyOwed: boolean };

type ExplanationListProps = { heading: string; items: string[] };

const ExplanationList = ({ heading, items }: ExplanationListProps) => (
  <div>
    <h4 className="font-medium text-foreground">{heading}</h4>
    <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  </div>
);

export const ClosureExplanation = ({ isMoneyOwed }: ClosureExplanationProps) => (
  <div className="mb-4 space-y-4 rounded-xl border border-border bg-card p-4 text-sm">
    <h3 className="font-semibold text-foreground">{CLOSURE_EXPLANATION_COPY.heading}</h3>
    <ExplanationList
      heading={CLOSURE_EXPLANATION_COPY.hiddenHeading}
      items={CLOSURE_EXPLANATION_COPY.hiddenItems}
    />
    <ExplanationList
      heading={CLOSURE_EXPLANATION_COPY.deletedHeading}
      items={CLOSURE_EXPLANATION_COPY.deletedItems}
    />
    <ExplanationList
      heading={CLOSURE_EXPLANATION_COPY.keptHeading}
      items={CLOSURE_EXPLANATION_COPY.keptItems}
    />
    {isMoneyOwed && (
      <div>
        <h4 className="font-medium text-foreground">{CLOSURE_EXPLANATION_COPY.moneyOwedHeading}</h4>
        <p className="mt-1 text-muted-foreground">{CLOSURE_EXPLANATION_COPY.moneyOwedText}</p>
      </div>
    )}
    <div>
      <h4 className="font-medium text-foreground">{CLOSURE_EXPLANATION_COPY.reopenHeading}</h4>
      <p className="mt-1 text-muted-foreground">{CLOSURE_EXPLANATION_COPY.reopenText}</p>
    </div>
    <div>
      <h4 className="font-medium text-foreground">{CLOSURE_EXPLANATION_COPY.downloadHeading}</h4>
      <p className="mt-1 mb-2 text-muted-foreground">{CLOSURE_EXPLANATION_COPY.downloadText}</p>
      <DownloadDataButton />
    </div>
  </div>
);
