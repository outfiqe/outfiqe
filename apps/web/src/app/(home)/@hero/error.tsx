"use client";

import { HomeSectionError } from "@/components/HomeSectionError";

const HeroError = ({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) => (
  <div className="pt-20">
    <HomeSectionError sectionName="Highlights" error={error} retry={reset} />
  </div>
);

export default HeroError;
