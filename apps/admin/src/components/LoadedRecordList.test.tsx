import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { LoadedRecordList } from "./LoadedRecordList";

type TeamMember = { id: string; name: string; email: string; status: "ACTIVE" | "LEFT" };

const FIRST_NAMES = ["Asha", "Bina", "Chet", "Dipa", "Esha", "Fuzz"];
const DEPARTED_NAME = "Fuzz";

const team: TeamMember[] = FIRST_NAMES.map((name) => ({
  id: name,
  name,
  email: `${name.toLowerCase()}@outfiqe.test`,
  status: name === DEPARTED_NAME ? "LEFT" : "ACTIVE",
}));

const renderTeam = (records: TeamMember[]) =>
  render(
    <LoadedRecordList
      label="Team"
      noun={{ singular: "person", plural: "people" }}
      records={records}
      searchPlaceholder="Search by name or email"
      searchableTextsOf={({ name, email }) => [name, email]}
      statusFilter={{
        label: "Filter by access",
        options: [
          { value: "ACTIVE", label: "Active" },
          { value: "LEFT", label: "Left" },
        ],
        statusOf: ({ status }) => status,
      }}
      emptyMessage="Nobody yet."
      isLoading={false}
      errorMessage={null}
      onRetry={vi.fn()}
      renderRecord={({ name }) => <span>{name}</span>}
    />,
  );

describe("LoadedRecordList", () => {
  it("keeps a short list free of search and filters", () => {
    renderTeam(team.slice(1));

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Filter by access" })).not.toBeInTheDocument();
    expect(screen.getByText("Bina")).toBeInTheDocument();
  });

  it("shows the list's own empty message when there is nothing at all", () => {
    renderTeam([]);

    expect(screen.getByText("Nobody yet.")).toBeInTheDocument();
  });

  it("filters by status and shows how many records each status has", async () => {
    renderTeam(team);
    expect(screen.getByRole("button", { name: "All (6)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Active (5)" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Left (1)" }));

    expect(screen.getByText("Fuzz")).toBeInTheDocument();
    expect(screen.queryByText("Asha")).not.toBeInTheDocument();
    expect(screen.getByText("1 person")).toBeInTheDocument();
  });

  it("searches any of the given texts, ignoring case, and counts only the matches", async () => {
    renderTeam(team);
    const searchBox = screen.getByRole("textbox", { name: "Search team" });

    await userEvent.type(searchBox, "ASHA@");
    expect(screen.getByText("Asha")).toBeInTheDocument();
    expect(screen.queryByText("Bina")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Active (1)" })).toBeInTheDocument();

    await userEvent.type(searchBox, "nobody");
    expect(screen.getByText('No people match "ASHA@nobody".')).toBeInTheDocument();
  });

  it("says so when no record has the chosen status", async () => {
    renderTeam(team.map((member) => ({ ...member, status: "ACTIVE" })));

    await userEvent.click(screen.getByRole("button", { name: "Left" }));

    expect(screen.getByText("No people with this status.")).toBeInTheDocument();
  });
});
