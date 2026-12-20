import { readFileSync } from "node:fs";
import path from "node:path";

import { parsePolicyMarkup } from "@outfiqe/utils";
import { describe, expect, it } from "vitest";

const MIGRATION_PATH = path.resolve(
  import.meta.dirname,
  "../../../prisma/migrations/20261219180000_publish_community_guidelines_v1/migration.sql",
);
const BODY_QUOTE = "$community_guidelines_v1$";
const EXPECTED_HEADING_COUNT = 11;

const readMigratedBody = (): string => {
  const [, body] = readFileSync(MIGRATION_PATH, "utf8").split(BODY_QUOTE);
  if (body === undefined) throw new Error("The migration does not contain the guidelines body.");
  return body;
};

describe("the community guidelines published by migration", () => {
  it("parses into the numbered headings with no stray whitespace around the body", () => {
    const body = readMigratedBody();
    const headings = parsePolicyMarkup(body).filter(({ kind }) => kind === "heading");

    expect(headings).toHaveLength(EXPECTED_HEADING_COUNT);
    expect(body).toBe(body.trim());
  });

  it("only inserts when no version of the document exists yet", () => {
    expect(readFileSync(MIGRATION_PATH, "utf8")).toContain("WHERE NOT EXISTS");
  });
});
