import Link from "next/link";

import { cn } from "@/shared/lib/cn";

import type { FooterLinkGroup } from "./siteFooter.constants";

const TAG_SHAPE_CLASS_NAME =
  "rounded-b-2xl [clip-path:polygon(18%_0,82%_0,100%_2.125rem,100%_100%,0_100%,0_2.125rem)]";

export const FooterTag = ({ title, links, tiltClassName, isAccent = false }: FooterLinkGroup) => (
  <div
    className={cn(
      "relative origin-top pt-12 transition-transform duration-500 ease-[cubic-bezier(0.3,1.6,0.5,1)] focus-within:rotate-0 hover:rotate-0 motion-reduce:transition-none",
      tiltClassName,
    )}
  >
    <nav
      aria-label={title}
      className={cn(
        "px-3.5 pb-5 pt-11 sm:px-6",
        TAG_SHAPE_CLASS_NAME,
        isAccent ? "bg-primary text-primary-foreground" : "bg-background text-foreground",
      )}
    >
      <h3 className="font-display text-lg font-bold sm:text-xl">{title}</h3>
      <ul className="mt-1.5">
        {links.map(({ href, label }) => (
          <li key={label}>
            <Link
              href={href}
              prefetch={false}
              className="flex min-h-11 items-center rounded-sm text-sm leading-snug underline-offset-4 outline-offset-2 outline-current hover:underline focus-visible:outline-2 sm:text-[15px] lg:min-h-9"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
    <span
      aria-hidden
      className={cn(
        "absolute left-1/2 top-[3.8125rem] size-4 -translate-x-1/2 rounded-full bg-primary-foreground ring-4",
        isAccent ? "ring-card" : "ring-primary",
      )}
    />
    <span
      aria-hidden
      className="absolute -top-2 left-1/2 h-[4.75rem] w-0.5 -translate-x-1/2 bg-border"
    />
  </div>
);
