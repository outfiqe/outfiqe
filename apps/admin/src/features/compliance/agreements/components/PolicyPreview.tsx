import { parsePolicyMarkup } from "@outfiqe/utils";

export const PolicyPreview = ({ body }: { body: string }) => {
  const blocks = parsePolicyMarkup(body);

  if (blocks.length === 0) {
    return <p className="text-sm text-muted-foreground">Nothing to preview yet.</p>;
  }

  return (
    <div className="space-y-3 break-words text-sm text-foreground">
      {blocks.map((block, position) => {
        if (block.kind === "heading") {
          return (
            <h3 key={position} className="font-display text-base font-bold">
              {block.text}
            </h3>
          );
        }
        if (block.kind === "paragraph") return <p key={position}>{block.text}</p>;
        return (
          <ul key={position} className="list-disc pl-5">
            {block.entries.map((entry, entryPosition) => (
              <li key={entryPosition}>{entry}</li>
            ))}
          </ul>
        );
      })}
    </div>
  );
};
