import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ResponseDueNotice } from "./ResponseDueNotice";

const DUE_AT = "2026-01-17T00:00:00.000Z";

describe("ResponseDueNotice", () => {
  it("shows when a response is due", () => {
    render(<ResponseDueNotice status="OPEN" responseDueAt={DUE_AT} isResponseOverdue={false} />);

    expect(screen.getByText(/Response due by/)).toBeInTheDocument();
  });

  it("stays silent once the request is resolved", () => {
    const { container } = render(
      <ResponseDueNotice status="RESOLVED" responseDueAt={DUE_AT} isResponseOverdue={false} />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
