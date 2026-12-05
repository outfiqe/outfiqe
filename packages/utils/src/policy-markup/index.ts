const HEADING_PREFIX = "## ";
const BULLET_PREFIX = "- ";

export type PolicyBlock =
  | { kind: "heading"; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "list"; entries: string[] };

export const parsePolicyMarkup = (body: string): PolicyBlock[] => {
  const blocks: PolicyBlock[] = [];
  let paragraphLines: string[] = [];
  let bulletEntries: string[] = [];

  const closeParagraph = () => {
    if (paragraphLines.length === 0) return;
    blocks.push({ kind: "paragraph", text: paragraphLines.join(" ") });
    paragraphLines = [];
  };

  const closeList = () => {
    if (bulletEntries.length === 0) return;
    blocks.push({ kind: "list", entries: bulletEntries });
    bulletEntries = [];
  };

  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim();

    if (!line) {
      closeParagraph();
      closeList();
    } else if (line.startsWith(HEADING_PREFIX)) {
      closeParagraph();
      closeList();
      blocks.push({ kind: "heading", text: line.slice(HEADING_PREFIX.length).trim() });
    } else if (line.startsWith(BULLET_PREFIX)) {
      closeParagraph();
      bulletEntries.push(line.slice(BULLET_PREFIX.length).trim());
    } else {
      closeList();
      paragraphLines.push(line);
    }
  }

  closeParagraph();
  closeList();
  return blocks;
};
