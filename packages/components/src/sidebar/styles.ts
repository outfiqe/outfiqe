export const focusRingClass =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export const railClass =
  "sticky top-[4.5rem] flex max-h-[calc(100dvh-9rem)] min-h-0 flex-col gap-4 overflow-hidden";

export const fillRailClass = "flex h-full min-h-0 flex-col gap-4 overflow-hidden [&_li_a]:min-h-11";

export const cardClass = "rounded-[28px] border border-border bg-card p-3 shadow-sm";

export const navBadgeClass =
  "ml-auto shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase leading-none tracking-wide";

export const navBadgeRestingClass = "bg-primary/10 text-primary-strong";

export const navBadgeActiveClass = "bg-primary-foreground/10 text-primary-foreground";

export const navListClass = "flex flex-col gap-1.5";

export const sidebarScrollClass =
  "[scrollbar-width:thin] [scrollbar-color:hsl(var(--border))_transparent] " +
  "[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent " +
  "[&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border";

export const sectionsScrollClass = `flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overflow-x-hidden pr-1.5 ${sidebarScrollClass}`;

export const navLinkBaseClass = `relative flex items-center rounded-2xl text-sm transition-colors ${focusRingClass}`;

export const navLinkCollapsedClass = "size-11 shrink-0 justify-center";

export const navLinkExpandedClass = "min-w-0 flex-1 gap-3 px-3.5 py-2.5";

export const navLinkActiveClass =
  "bg-primary font-semibold text-primary-foreground shadow-sm cursor-pointer";

export const navLinkAncestorActiveClass = "bg-muted font-semibold text-foreground cursor-pointer";

export const navLinkInactiveClass =
  "font-medium text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer";

export const toggleButtonClass = `flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-sm transition-colors hover:bg-muted hover:text-foreground ${focusRingClass}`;

export const sectionHeadingClass =
  "px-1.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70";

export const footerListClass = "flex flex-col gap-1.5";

export const sidebarWidthClass = (collapsed: boolean): string =>
  `transition-[width] duration-200 ${collapsed ? "w-[4.75rem]" : "w-64"}`;
