"use client";

import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Select,
} from "@outfiqe/design-system";
import {
  MUSE_SOCIAL_PLATFORM,
  MUSE_SOCIAL_PLATFORM_LABELS,
  normalizeMuseSocialProfile,
} from "@outfiqe/utils";
import { useFormContext, useWatch } from "react-hook-form";

import type { MuseApplicationFormValues } from "../schemas/museApplicationForm.schema";
import { ConsentCheckbox } from "./ConsentCheckbox";

const SOCIAL_PLATFORMS = Object.values(MUSE_SOCIAL_PLATFORM);

type SocialProfileFieldsProps = { isOptional?: boolean };

export const SocialProfileFields = ({ isOptional = false }: SocialProfileFieldsProps) => {
  const { control } = useFormContext<MuseApplicationFormValues>();
  const [socialPlatform, socialProfile] = useWatch({
    control,
    name: ["socialPlatform", "socialProfile"],
  });
  const resolvedProfile = normalizeMuseSocialProfile(socialPlatform, socialProfile);

  return (
    <section aria-labelledby="muse-social-heading" className="space-y-4">
      <div>
        <h2 id="muse-social-heading" className="font-display text-lg font-bold text-foreground">
          {isOptional ? "Your social profile (optional)" : "Your social profile"}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {isOptional
            ? "Our team will look at your Outfiqe profile and looks. If you also share fashion content elsewhere, you can add a link to help them know you better."
            : "This option is for people who regularly create or share fashion content on social media. Make sure your profile is public and has enough fashion posts for our team to review."}
        </p>
      </div>

      <FormField
        control={control}
        name="socialPlatform"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Platform</FormLabel>
            <FormControl>
              <Select
                ref={field.ref}
                name={field.name}
                value={field.value}
                onChange={(event) => field.onChange(event.target.value)}
                onBlur={field.onBlur}
              >
                {SOCIAL_PLATFORMS.map((platform) => (
                  <option key={platform} value={platform}>
                    {MUSE_SOCIAL_PLATFORM_LABELS[platform]}
                  </option>
                ))}
              </Select>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="socialProfile"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Username or profile link</FormLabel>
            <FormControl>
              <Input placeholder="@yourname or https://..." autoComplete="off" {...field} />
            </FormControl>
            <FormDescription aria-live="polite">
              {resolvedProfile ? (
                <>
                  We&apos;ll look at{" "}
                  <a
                    href={resolvedProfile.profileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-foreground underline underline-offset-2"
                  >
                    {resolvedProfile.profileUrl}
                  </a>
                </>
              ) : (
                "Paste your link or type your username."
              )}
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="space-y-1">
        {isOptional && (
          <p className="text-xs text-muted-foreground">
            If you add a link, please confirm the three statements below.
          </p>
        )}
        <ConsentCheckbox name="profileIsPublic" label="My profile is public." />
        <ConsentCheckbox
          name="profileHasFashionContent"
          label="It has fashion posts our team can look at."
        />
        <ConsentCheckbox name="ownsProfile" label="This profile is mine." />
      </div>

      <p className="text-sm text-muted-foreground">
        Our team reviews your profile by hand. Follower count alone doesn&apos;t decide it.
      </p>
    </section>
  );
};
