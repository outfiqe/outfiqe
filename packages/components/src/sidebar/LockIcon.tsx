import type { ReactElement } from "react";

import { cx } from "./cx";

export const LockIcon = ({ className }: { className?: string }): ReactElement => (
  <svg
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
    className={cx("size-3.5 shrink-0", className)}
  >
    <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
    <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);
