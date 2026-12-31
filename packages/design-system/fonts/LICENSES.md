# Bundled fonts

| Family              | Role                                  | Files                                                                                               | Licence                                                                       |
| ------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Hanken Grotesk      | body / UI (`--font-body`)             | `hanken-grotesk-latin.woff2`, `hanken-grotesk-latin-ext.woff2` (variable, weight 400–800)           | [SIL Open Font License 1.1](https://openfontlicense.org/) — Hanken Design Co. |
| Bricolage Grotesque | display / headings (`--font-display`) | `bricolage-grotesque-latin.woff2`, `bricolage-grotesque-latin-ext.woff2` (variable, weight 200–800) | [SIL Open Font License 1.1](https://openfontlicense.org/) — Mathieu Triay     |

Both are self-hosted (declared in `../fonts.css`, imported by `../tokens.css`). No runtime
request to Google Fonts.

## Why these

The previous pairing (Space Grotesk + Inter) is the pairing generic UIs converge on, and Space
Grotesk's geometric coldness read as "tech startup", not fashion. Hanken Grotesk is a modern
neutral grotesque close to what Everlane / COS commission, tuned for legibility at small sizes
across a broad age range; Bricolage Grotesque is a compact display grotesque with more character,
chosen by comparing it with other title fonts on the real homepage. Both are variable fonts that
cover the weights the design system uses, so `font-bold` / `font-extrabold` never fall back to
browser faux-bold.

Titles are drawn at weight 800: `../fonts.css` maps `font-bold` on a `.font-display` element to 800
and tightens its letter spacing slightly. A `tracking-*` class on the element still wins.
