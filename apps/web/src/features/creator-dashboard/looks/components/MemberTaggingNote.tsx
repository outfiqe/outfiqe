import Link from "next/link";

const MUSE_INFO_PATH = "/for-creators";

export const MemberTaggingNote = () => (
  <p className="border-t border-border pt-4 text-xs text-muted-foreground">
    Tagging products and earning from them opens up once you become a muse.{" "}
    <Link
      href={MUSE_INFO_PATH}
      className="font-medium text-foreground underline underline-offset-2"
    >
      Learn how to become a muse
    </Link>
    . You can still mention a product in your caption.
  </p>
);
