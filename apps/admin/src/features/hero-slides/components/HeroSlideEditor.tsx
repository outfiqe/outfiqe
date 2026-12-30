import { zodResolver } from "@hookform/resolvers/zod";
import {
  Button,
  Form,
  FormBanner,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  RadioGroup,
  Switch,
} from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { MAX_HERO_PRODUCTS } from "@outfiqe/utils";
import { useForm } from "react-hook-form";

import { ProductSelector } from "@/components/ProductSelector";
import { getErrorMessage } from "@/lib/errorMessages";
import { FORM_VALIDATION_MODE } from "@/lib/formValidation";

import { heroSlidesApi } from "../api/heroSlidesApi";
import type { HeroSlide } from "../api/heroSlidesSchemas";
import { HERO_SLIDES_QUERY_KEY, TITLE_TONE_OPTIONS } from "../constants/heroSlides";
import {
  EMPTY_HERO_SLIDE_FORM,
  heroSlideFormSchema,
  type HeroSlideFormValues,
} from "../schemas/heroSlideForm.schema";
import { toHeroSlideFormValues, toSaveHeroSlideInput } from "../utils/heroSlideForm.utils";
import { HeroSlidePhotoFields } from "./HeroSlidePhotoFields";
import { HeroSlideTextFields } from "./HeroSlideTextFields";

type HeroSlideEditorProps = {
  slide?: HeroSlide;
  onClose: () => void;
};

export const HeroSlideEditor = ({ slide, onClose }: HeroSlideEditorProps) => {
  const form = useForm<HeroSlideFormValues>({
    resolver: zodResolver(heroSlideFormSchema),
    defaultValues: slide ? toHeroSlideFormValues(slide) : EMPTY_HERO_SLIDE_FORM,
    mode: FORM_VALIDATION_MODE,
  });

  const save = useApiMutation({
    mutationFn: (values: HeroSlideFormValues) => {
      const input = toSaveHeroSlideInput(values);
      return slide ? heroSlidesApi.update(slide.id, input) : heroSlidesApi.create(input);
    },
    invalidateKeys: [HERO_SLIDES_QUERY_KEY],
    successMessage: slide ? "Hero slide saved." : "Hero slide created. Publish it to show it.",
    onSuccess: onClose,
  });

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit((values) => save.mutate(values))}
        noValidate
        aria-label={slide ? `Edit ${slide.title}` : "New hero slide"}
        className="space-y-6 rounded-xl border border-border bg-card p-4 sm:p-6"
      >
        <div className="grid gap-8 lg:grid-cols-2">
          <HeroSlidePhotoFields />

          <div className="space-y-6">
            <HeroSlideTextFields />
            <FormField
              control={form.control}
              name="titleTone"
              render={({ field }) => (
                <RadioGroup
                  legend="Title colour"
                  isLegendVisible
                  options={TITLE_TONE_OPTIONS}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
            <FormField
              control={form.control}
              name="products"
              render={({ field }) => (
                <div>
                  <ProductSelector
                    heading="Products on the banner"
                    selectedProducts={field.value}
                    onChange={field.onChange}
                    maxProducts={MAX_HERO_PRODUCTS}
                  />
                  <p className="mt-2 text-xs text-muted-foreground">
                    Optional, up to {MAX_HERO_PRODUCTS}. Not shown on phones. A product that stops
                    being on sale disappears by itself.
                  </p>
                </div>
              )}
            />
            <FormField
              control={form.control}
              name="isSponsored"
              render={({ field: { value, onChange, ...field } }) => (
                <FormItem className="mt-0 flex items-center justify-between gap-4 space-y-0">
                  <FormLabel>A brand paid for this slide (shows &ldquo;Sponsored&rdquo;)</FormLabel>
                  <FormControl>
                    <Switch
                      {...field}
                      checked={value}
                      onChange={(event) => onChange(event.target.checked)}
                    />
                  </FormControl>
                </FormItem>
              )}
            />
          </div>
        </div>

        {save.isError && <FormBanner>{getErrorMessage(save.error)}</FormBanner>}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" isLoading={save.isPending}>
            {slide ? "Save changes" : "Create slide"}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
};
