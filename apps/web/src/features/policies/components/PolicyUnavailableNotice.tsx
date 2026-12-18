import { Button, FormBanner } from "@outfiqe/design-system";

type PolicyUnavailableNoticeProps = {
  retryPath: string;
};

export const PolicyUnavailableNotice = ({ retryPath }: PolicyUnavailableNoticeProps) => (
  <FormBanner tone="neutral" className="mb-8">
    <p className="font-medium">This may not be the latest version.</p>
    <p className="mt-1">
      We couldn&apos;t check for the current published version, so this page is showing the text
      built into the site.
    </p>
    <Button asChild variant="outline" size="sm" className="mt-3">
      <a href={retryPath}>Try again</a>
    </Button>
  </FormBanner>
);
