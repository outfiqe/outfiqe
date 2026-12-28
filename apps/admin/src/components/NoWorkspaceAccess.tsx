import { Button } from "@outfiqe/design-system";
import { ShieldAlert } from "lucide-react";

export const NoWorkspaceAccess = ({ mainSiteUrl }: { mainSiteUrl: string }) => (
  <div
    role="status"
    className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background px-6 text-center text-sm text-foreground"
  >
    <ShieldAlert className="size-6 text-muted-foreground" aria-hidden="true" />
    <p className="font-medium">Your account doesn&apos;t have access to a workspace.</p>
    <p className="text-muted-foreground">
      If you work for a brand, ask the brand owner to invite you or check your access.
    </p>
    <Button asChild className="mt-2">
      <a href={mainSiteUrl}>Go to Outfiqe</a>
    </Button>
  </div>
);
