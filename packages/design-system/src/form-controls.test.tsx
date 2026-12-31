import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Badge } from "./badge";
import { Checkbox } from "./checkbox";
import { MultiSelect } from "./multi-select";
import { ProgressBar } from "./progress-bar";
import { Rating } from "./rating";
import { Select } from "./select";
import { Switch } from "./switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";
import { Textarea } from "./textarea";
import { ThemeToggle } from "./theme-toggle";

const SIZE_OPTIONS = [
  { value: "s", label: "Small" },
  { value: "m", label: "Medium" },
];

describe("native form controls", () => {
  it("reports a change from a checkbox and a switch", () => {
    const toggle = vi.fn();
    render(
      <>
        <Checkbox aria-label="Accept terms" onChange={toggle} />
        <Switch aria-label="Cash on delivery" onChange={toggle} />
      </>,
    );

    fireEvent.click(screen.getByRole("checkbox", { name: "Accept terms" }));
    fireEvent.click(screen.getByRole("switch", { name: "Cash on delivery" }));

    expect(toggle).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("switch")).toBeChecked();
  });

  it("reports typing and choosing", () => {
    const type = vi.fn();
    const choose = vi.fn();
    render(
      <>
        <Textarea aria-label="Bio" onChange={(event) => type(event.target.value)} />
        <Select aria-label="City" onChange={(event) => choose(event.target.value)}>
          <option value="kathmandu">Kathmandu</option>
          <option value="pokhara">Pokhara</option>
        </Select>
      </>,
    );

    fireEvent.change(screen.getByRole("textbox", { name: "Bio" }), { target: { value: "Hi" } });
    fireEvent.change(screen.getByRole("combobox", { name: "City" }), {
      target: { value: "pokhara" },
    });

    expect(type).toHaveBeenCalledWith("Hi");
    expect(choose).toHaveBeenCalledWith("pokhara");
  });
});

describe("Badge", () => {
  it("shows a dot unless it is turned off", () => {
    const { container, rerender } = render(<Badge tone="success">Paid</Badge>);
    expect(container.querySelector("[aria-hidden]")).toBeInTheDocument();

    rerender(<Badge showDot={false}>Paid</Badge>);
    expect(container.querySelector("[aria-hidden]")).not.toBeInTheDocument();
    expect(screen.getByText("Paid")).toBeInTheDocument();
  });
});

describe("MultiSelect", () => {
  it("adds an option from the list", () => {
    const changeSizes = vi.fn();
    render(<MultiSelect options={SIZE_OPTIONS} value={["s"]} onChange={changeSizes} />);

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "m" } });

    expect(changeSizes).toHaveBeenCalledWith(["s", "m"]);
    expect(screen.queryByRole("option", { name: "Small" })).not.toBeInTheDocument();
  });

  it("removes a chosen option", () => {
    const changeSizes = vi.fn();
    render(<MultiSelect options={SIZE_OPTIONS} value={["s", "m"]} onChange={changeSizes} />);

    fireEvent.click(screen.getByRole("button", { name: "Remove Small" }));

    expect(changeSizes).toHaveBeenCalledWith(["m"]);
  });

  it("closes the list when everything is chosen", () => {
    render(<MultiSelect options={SIZE_OPTIONS} value={["s", "m"]} onChange={vi.fn()} />);

    expect(screen.getByRole("combobox")).toBeDisabled();
    expect(screen.getByRole("option", { name: "All selected" })).toBeInTheDocument();
  });
});

describe("ProgressBar", () => {
  it.each([
    [25, 100, "25%"],
    [150, 100, "100%"],
    [-5, 100, "0%"],
    [5, 0, "0%"],
  ])("fills %i of %i to %s", (value, max, expectedWidth) => {
    render(<ProgressBar value={value} max={max} label="XP" />);

    expect(screen.getByRole("progressbar", { name: "XP" }).firstElementChild).toHaveStyle({
      width: expectedWidth,
    });
  });
});

describe("Rating", () => {
  it("reads out the score when it can't be changed", () => {
    render(<Rating value={3.5} />);

    expect(screen.getByRole("img", { name: "3.5 out of 5 stars" })).toBeInTheDocument();
  });

  it("lets a shopper choose a score", () => {
    const rate = vi.fn();
    render(<Rating value={2} onChange={rate} />);

    expect(screen.getByRole("radio", { name: "Rate 2 out of 5 stars" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "Rate 4 out of 5 stars" }));

    expect(rate).toHaveBeenCalledWith(4);
  });

  it("previews the meaning of a score while pointing at it", () => {
    const starQualityLabelByValue = { 1: "Poor", 2: "Fair", 3: "Good", 4: "Great", 5: "Perfect" };
    render(
      <Rating value={0} onChange={vi.fn()} starQualityLabelByValue={starQualityLabelByValue} />,
    );
    const perfectStar = screen.getByRole("radio", { name: "Rate 5 out of 5 stars: Perfect" });

    fireEvent.mouseEnter(perfectStar);
    expect(screen.getByText("Perfect")).toBeInTheDocument();
    fireEvent.mouseLeave(screen.getByRole("radiogroup"));
    expect(screen.queryByText("Perfect")).not.toBeInTheDocument();

    fireEvent.focus(perfectStar);
    expect(screen.getByText("Perfect")).toBeInTheDocument();
    fireEvent.blur(perfectStar);
    expect(screen.queryByText("Perfect")).not.toBeInTheDocument();
  });
});

describe("Tabs", () => {
  it("shows the panel of the chosen tab", () => {
    render(
      <Tabs defaultValue="drops">
        <TabsList>
          <TabsTrigger value="drops">Drops</TabsTrigger>
          <TabsTrigger value="saved">Saved</TabsTrigger>
        </TabsList>
        <TabsContent value="drops">Your drops</TabsContent>
        <TabsContent value="saved">Your saved pieces</TabsContent>
      </Tabs>,
    );

    fireEvent.mouseDown(screen.getByRole("tab", { name: "Saved" }));

    expect(screen.getByText("Your saved pieces")).toBeInTheDocument();
    expect(screen.queryByText("Your drops")).not.toBeInTheDocument();
  });
});

describe("ThemeToggle", () => {
  it("names the mode it switches to", () => {
    render(<ThemeToggle />);
    const labelBefore = screen.getByRole("button").getAttribute("aria-label");

    fireEvent.click(screen.getByRole("button"));

    expect(screen.getByRole("button").getAttribute("aria-label")).not.toBe(labelBefore);
  });
});
