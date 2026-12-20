import { Button, type ButtonProps } from "@outfiqe/design-system";
import Link from "next/link";

import { MUSE_APPLY_PATH } from "@/features/muse-application/constants/museApplication.constants";

type ApplyAsCreatorButtonProps = {
  label?: string;
  variant?: ButtonProps["variant"];
};

const DEFAULT_LABEL = "Apply to become a muse";

export const ApplyAsCreatorButton = ({
  label = DEFAULT_LABEL,
  variant,
}: ApplyAsCreatorButtonProps) => (
  <Button asChild variant={variant}>
    <Link href={MUSE_APPLY_PATH}>{label}</Link>
  </Button>
);
