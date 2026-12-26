import { Badge } from "@outfiqe/design-system";

import type { MuseApplicationDetail } from "../api/creatorsSchemas";
import { toStyleInterestLabel } from "../utils/museApplication.utils";
import { MuseApplicationSection } from "./MuseApplicationSection";

const NOT_PROVIDED = "Not provided";
const NO_APPLICANT_NOTE = "No note";

const Answer = ({ question, answer }: { question: string; answer: string | null }) => (
  <div>
    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
      {question}
    </dt>
    <dd className="mt-0.5 whitespace-pre-wrap text-sm text-foreground">{answer || NOT_PROVIDED}</dd>
  </div>
);

export const ApplicationAnswers = ({ detail }: { detail: MuseApplicationDetail }) => {
  const { introduction, whyMuse, styleInterests, contentExperience, preferredChannel } = detail;

  const hasLegacyAnswers = whyMuse !== "" || styleInterests.length > 0;

  if (!hasLegacyAnswers) {
    return (
      <MuseApplicationSection title="Note from the applicant">
        <p className="whitespace-pre-wrap text-sm text-foreground">
          {introduction || NO_APPLICANT_NOTE}
        </p>
      </MuseApplicationSection>
    );
  }

  return (
    <MuseApplicationSection title="Their answers">
      <dl className="space-y-3">
        <Answer question="Introduction" answer={introduction} />
        <Answer question="Why they want to be a muse" answer={whyMuse} />
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Style interests
          </dt>
          <dd className="mt-1 flex flex-wrap gap-1.5">
            {styleInterests.map((styleInterest) => (
              <Badge key={styleInterest} tone="neutral" showDot={false}>
                {toStyleInterestLabel(styleInterest)}
              </Badge>
            ))}
          </dd>
        </div>
        <Answer question="Content experience" answer={contentExperience} />
        <Answer question="Preferred channel" answer={preferredChannel} />
      </dl>
    </MuseApplicationSection>
  );
};
