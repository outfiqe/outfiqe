"use client";

import { useState } from "react";

const TOP_LEVEL_DEPTH = 0;
const LAST_STEP_OFFSET = 1;
const NEXT_STEP_OFFSET = 1;

export type LocationBrowseStep = {
  id: string;
  name: string;
};

export const useLocationBrowseTrail = () => {
  const [trail, setTrail] = useState<LocationBrowseStep[]>([]);

  const currentStep = trail.at(-LAST_STEP_OFFSET) ?? null;

  const drillInto = (step: LocationBrowseStep) => setTrail((previous) => [...previous, step]);
  const goBackOneStep = () =>
    setTrail((previous) => previous.slice(TOP_LEVEL_DEPTH, -LAST_STEP_OFFSET));
  const goToRoot = () => setTrail([]);
  const goToStepAt = (stepIndex: number) =>
    setTrail((previous) => previous.slice(TOP_LEVEL_DEPTH, stepIndex + NEXT_STEP_OFFSET));

  return {
    trail,
    currentStep,
    parentId: currentStep?.id ?? null,
    isAtTopLevel: currentStep === null,
    drillInto,
    goBackOneStep,
    goToRoot,
    goToStepAt,
  };
};
