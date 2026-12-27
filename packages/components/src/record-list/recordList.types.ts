import type { ComponentType, ReactNode } from "react";

export type RecordLinkProps = {
  href: string;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
};

export type RecordLinkComponent = ComponentType<RecordLinkProps>;

export type BadgeTone = "neutral" | "positive" | "success" | "negative";

export type StatusDescription = { label: string; tone: BadgeTone };

export type RecordNoun = { singular: string; plural: string };

export type RecordFilterOption<TValue extends string> = {
  value: TValue;
  label: string;
  count?: number;
};
