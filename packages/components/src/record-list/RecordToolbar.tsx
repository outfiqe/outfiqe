import { SearchInput } from "@outfiqe/design-system";
import type { ReactNode } from "react";

type RecordSearch = {
  value: string;
  onValueChange: (value: string) => void;
  label: string;
  placeholder: string;
};

type RecordToolbarProps = { search?: RecordSearch; children?: ReactNode };

export const RecordToolbar = ({ search, children }: RecordToolbarProps) => (
  <div className="z-10 my-4 space-y-3 bg-background py-2 sm:sticky sm:top-[var(--site-header-height,0px)]">
    {search && (
      <SearchInput
        value={search.value}
        onValueChange={search.onValueChange}
        ariaLabel={search.label}
        placeholder={search.placeholder}
        className="max-w-md"
      />
    )}
    {children && (
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">{children}</div>
    )}
  </div>
);
