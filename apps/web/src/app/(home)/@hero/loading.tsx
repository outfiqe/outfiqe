import { Skeleton } from "@outfiqe/design-system";

import {
  HERO_HEIGHT_CLASS,
  HERO_PULLS_NEXT_SECTION_UP_CLASS,
} from "@/features/landing/constants/heroLayout";
import { cn } from "@/shared/lib/cn";

const HeroLoading = () => (
  <section
    role="status"
    aria-label="Loading highlights"
    className={HERO_PULLS_NEXT_SECTION_UP_CLASS}
  >
    <Skeleton className={cn("rounded-none", HERO_HEIGHT_CLASS)} />
  </section>
);

export default HeroLoading;
