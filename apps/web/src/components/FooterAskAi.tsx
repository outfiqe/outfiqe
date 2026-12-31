import { ArrowUpRight } from "lucide-react";

import { FOOTER_AI_ASSISTANT_LINKS } from "./siteFooter.constants";

const ASK_AI_LABEL_ID = "footer-ask-ai-label";

export const FooterAskAi = () => (
  <div>
    <p id={ASK_AI_LABEL_ID} className="text-sm font-semibold">
      New here? Ask AI what Outfiqe is
    </p>
    <ul aria-labelledby={ASK_AI_LABEL_ID} className="mt-3 flex flex-wrap gap-2">
      {FOOTER_AI_ASSISTANT_LINKS.map(({ label, href }) => (
        <li key={label}>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-background/30 px-4 text-sm font-semibold outline-offset-2 outline-primary transition-colors hover:border-primary hover:text-primary focus-visible:outline-2"
          >
            {label}
            <ArrowUpRight className="size-4" aria-hidden />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </li>
      ))}
    </ul>
  </div>
);
