import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DiscoveryStatusNote } from "./DiscoveryStatusNote";

describe("DiscoveryStatusNote", () => {
  it.each([
    [
      "HELD_NEW_ACCOUNT",
      "Only your followers and profile visitors see this for now. New accounts join Explore after their first week.",
    ],
    ["HELD_REVIEW", "This post is being reviewed and is only visible to you."],
    ["SUPPRESSED", "This post isn't shown in Explore."],
  ] as const)("explains the %s state", (discoveryStatus, note) => {
    render(<DiscoveryStatusNote discoveryStatus={discoveryStatus} />);

    expect(screen.getByText(note)).toBeInTheDocument();
  });

  it.each(["ELIGIBLE", null, undefined] as const)("renders nothing for %s", (discoveryStatus) => {
    const { container } = render(<DiscoveryStatusNote discoveryStatus={discoveryStatus} />);

    expect(container).toBeEmptyDOMElement();
  });
});
