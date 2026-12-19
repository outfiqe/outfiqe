import Link from "next/link";

import { MUSE_APPLY_PATH } from "@/features/muse-application/constants/museApplication.constants";

export const MemberTaggingNote = () => (
  <p className="border-t border-border pt-4 text-xs text-muted-foreground">
    Anyone can post. Tagging products and earning from them opens up once you become a muse, after
    you reach the requirements or by invitation.{" "}
    <Link
      href={MUSE_APPLY_PATH}
      className="font-medium text-foreground underline underline-offset-2"
    >
      See your path to muse
    </Link>
    . You can still mention a product in your caption.
  </p>
);
