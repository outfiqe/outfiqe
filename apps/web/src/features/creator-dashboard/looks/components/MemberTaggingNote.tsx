import Link from "next/link";

import { MUSE_APPLY_PATH } from "@/features/muse-application/constants/museApplication.constants";

export const MemberTaggingNote = () => (
  <p className="text-xs text-muted-foreground">
    Tags help people shop your look. Some brands review tags first. Earning from tags is for muses.{" "}
    <Link
      href={MUSE_APPLY_PATH}
      className="font-medium text-foreground underline underline-offset-2"
    >
      See your path to muse
    </Link>
    .
  </p>
);
