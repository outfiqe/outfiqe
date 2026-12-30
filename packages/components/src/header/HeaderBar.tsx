"use client";

import { type ReactElement, type ReactNode, useRef } from "react";

import { cx } from "./cx";
import {
  barClass,
  barCondensedClass,
  barExpandedClass,
  barFloatingExpandedClass,
  wrapClass,
  wrapCondensedClass,
  wrapExpandedClass,
  wrapFloatingClass,
  wrapFloatingExpandedClass,
  wrapStickyClass,
} from "./styles";
import { useHeaderHeightVar } from "./useHeaderHeightVar";

export type HeaderBarProps = {
  readonly children: ReactNode;
  readonly condensed?: boolean;
  readonly floating?: boolean;
  readonly className?: string;
};

export const HeaderBar = ({
  children,
  condensed = false,
  floating = false,
  className,
}: HeaderBarProps): ReactElement => {
  const headerRef = useRef<HTMLElement>(null);

  useHeaderHeightVar(headerRef);

  const expandedWrapClass = floating ? wrapFloatingExpandedClass : wrapExpandedClass;
  const expandedBarClass = floating ? barFloatingExpandedClass : barExpandedClass;

  return (
    <header
      ref={headerRef}
      className={cx(
        wrapClass,
        floating ? wrapFloatingClass : wrapStickyClass,
        condensed ? wrapCondensedClass : expandedWrapClass,
      )}
    >
      <div className={cx(barClass, condensed ? barCondensedClass : expandedBarClass, className)}>
        {children}
      </div>
    </header>
  );
};
