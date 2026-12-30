import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Textarea,
} from "@outfiqe/design-system";
import { useFormContext } from "react-hook-form";

import type { HeroSlideFormValues } from "../schemas/heroSlideForm.schema";

const TITLE_ROW_COUNT = 2;

const SINGLE_LINE_FIELDS = [
  { name: "tag", label: "Tag", placeholder: "Featured campaign" },
  { name: "description", label: "Description", placeholder: "New season. New you." },
  { name: "ctaLabel", label: "Button label", placeholder: "Shop the collection" },
  { name: "ctaHref", label: "Button link", placeholder: "/collections/dashain-edit-26" },
] as const;

export const HeroSlideTextFields = () => {
  const { control } = useFormContext<HeroSlideFormValues>();

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField
        control={control}
        name="title"
        render={({ field }) => (
          <FormItem className="mt-0 space-y-1.5 sm:col-span-2">
            <FormLabel>Title</FormLabel>
            <FormControl>
              <Textarea
                rows={TITLE_ROW_COUNT}
                className="min-h-0"
                placeholder={"Dress\nDifferent."}
                {...field}
              />
            </FormControl>
            <p className="text-xs text-muted-foreground">
              Two short lines look best. Up to 12 letters a line shows in the largest size.
            </p>
            <FormMessage />
          </FormItem>
        )}
      />
      {SINGLE_LINE_FIELDS.map(({ name, label, placeholder }) => (
        <FormField
          key={name}
          control={control}
          name={name}
          render={({ field }) => (
            <FormItem className="mt-0 space-y-1.5">
              <FormLabel>{label}</FormLabel>
              <FormControl>
                <Input placeholder={placeholder} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      ))}
    </div>
  );
};
