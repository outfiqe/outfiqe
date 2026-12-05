import { parsePolicyMarkup } from "@outfiqe/utils";

export const PolicyMarkup = ({ body }: { body: string }) => (
  <>
    {parsePolicyMarkup(body).map((block, position) => {
      if (block.kind === "heading") return <h2 key={position}>{block.text}</h2>;
      if (block.kind === "paragraph") return <p key={position}>{block.text}</p>;
      return (
        <ul key={position}>
          {block.entries.map((entry, entryPosition) => (
            <li key={entryPosition}>{entry}</li>
          ))}
        </ul>
      );
    })}
  </>
);
