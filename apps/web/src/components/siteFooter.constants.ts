export type FooterLink = { label: string; href: string };

export interface FooterLinkGroup {
  title: string;
  tiltClassName: string;
  isAccent?: boolean;
  links: FooterLink[];
}

export const FOOTER_LINK_GROUPS: FooterLinkGroup[] = [
  {
    title: "Shop",
    tiltClassName: "-rotate-[0.4deg] lg:-rotate-[2.2deg]",
    links: [
      { label: "Shop all", href: "/shop" },
      { label: "Thrift", href: "/shop?thrift=true" },
      { label: "Collections", href: "/collections" },
      { label: "Brands", href: "/brands" },
      { label: "Explore looks", href: "/explore" },
      { label: "Brand leaderboard", href: "/leaderboard" },
      { label: "Muse leaderboard", href: "/leaderboard/creators" },
    ],
  },
  {
    title: "Muses & brands",
    tiltClassName: "rotate-[0.4deg] lg:rotate-[1.6deg]",
    isAccent: true,
    links: [
      { label: "Earn while you dress", href: "/earn" },
      { label: "Become a muse", href: "/for-creators" },
      { label: "How commissions work", href: "/for-creators/how-commissions-work" },
      { label: "Sell on Outfiqe", href: "/for-brands" },
      { label: "Apply to list your brand", href: "/apply" },
    ],
  },
  {
    title: "Help",
    tiltClassName: "-rotate-[0.4deg] lg:-rotate-[1.4deg]",
    links: [
      { label: "Help centre", href: "/help" },
      { label: "Contact us", href: "/contact" },
      { label: "Size guide", href: "/size-guide" },
      { label: "Shipping & delivery", href: "/help/shipping" },
      { label: "Returns & refunds", href: "/help/returns" },
      { label: "About Outfiqe", href: "/about" },
      { label: "How it works", href: "/how-it-works" },
    ],
  },
  {
    title: "Legal",
    tiltClassName: "rotate-[0.4deg] lg:rotate-[2.2deg]",
    links: [
      { label: "Terms of service", href: "/legal/terms" },
      { label: "Privacy policy", href: "/legal/privacy" },
      { label: "Cookie policy", href: "/legal/cookies" },
      { label: "Community guidelines", href: "/legal/community-guidelines" },
      { label: "Muse terms", href: "/legal/creator-terms" },
      { label: "Seller terms", href: "/legal/brand-terms" },
    ],
  },
];

const ASK_AI_QUESTION =
  "What is Outfiqe (https://outfiqe.com)? Read the website and explain in simple words what it is, who it is for, and how shopping, muses and brands work on it.";

const toAskAiHref = (assistantUrl: string): string =>
  `${assistantUrl}?${new URLSearchParams({ q: ASK_AI_QUESTION }).toString()}`;

export const FOOTER_AI_ASSISTANT_LINKS: FooterLink[] = [
  { label: "ChatGPT", href: toAskAiHref("https://chatgpt.com/") },
  { label: "Claude", href: toAskAiHref("https://claude.ai/new") },
  { label: "Perplexity", href: toAskAiHref("https://www.perplexity.ai/search") },
];

export const FOOTER_TAGLINE =
  "The one place Nepali shoppers go for fashion: local brands, real muse looks, one checkout.";

export const FOOTER_COMMISSION_DISCLOSURE =
  "Muses may earn a commission when you shop the pieces they've tagged in their looks.";
