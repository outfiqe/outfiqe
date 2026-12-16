import { Button, FormBanner } from "@outfiqe/design-system";

export const LoadError = ({ message, onRetry }: { message: string; onRetry: () => void }) => (
  <div className="space-y-2">
    <FormBanner>{message}</FormBanner>
    <Button variant="outline" size="sm" onClick={onRetry}>
      Try again
    </Button>
  </div>
);
