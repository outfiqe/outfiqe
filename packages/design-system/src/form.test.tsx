import { fireEvent, render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { describe, expect, it } from "vitest";

import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "./form";
import { Input } from "./input";

const NameForm = () => {
  const form = useForm({ defaultValues: { name: "" } });
  return (
    <Form {...form}>
      <form onSubmit={(event) => void form.handleSubmit(() => {})(event)}>
        <FormField
          control={form.control}
          name="name"
          rules={{ required: "Enter your name." }}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Name</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormDescription>Shown on your profile.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <button type="submit">Save</button>
      </form>
    </Form>
  );
};

describe("Form", () => {
  it("links the label and the hint to the field", () => {
    render(<NameForm />);

    expect(screen.getByLabelText("Name")).toHaveAccessibleDescription("Shown on your profile.");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("links the error to the field after a failed submit", async () => {
    render(<NameForm />);

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Enter your name.");
    expect(screen.getByLabelText("Name")).toBeInvalid();
    expect(screen.getByLabelText("Name")).toHaveAccessibleDescription(
      "Shown on your profile. Enter your name.",
    );
  });

  it("explains the mistake when a label is used outside a field", () => {
    const OrphanLabel = () => (
      <Form {...useForm()}>
        <FormLabel>Name</FormLabel>
      </Form>
    );

    expect(() => render(<OrphanLabel />)).toThrow(
      "useFormField must be used within <FormField> and <FormItem>",
    );
  });
});
