"use client";

import { Button, Skeleton } from "@outfiqe/design-system";
import Link from "next/link";
import type { ReactNode } from "react";

import { useFocusOnMount } from "@/shared/hooks/useFocusOnMount";
import { ApiClientError } from "@/shared/lib/apiClient";
import { getErrorMessage } from "@/shared/lib/errorMessages";

import { CLOSURE_PAYOUT_LINK_INVALID_CODE } from "../api/closurePayoutDetailsSchemas";
import { useClosurePayoutLink } from "../hooks/useClosurePayoutLink";
import { useLinkTokenFromAddress } from "../hooks/useLinkTokenFromAddress";
import { useSubmitClosurePayoutDetails } from "../hooks/useSubmitClosurePayoutDetails";
import { ClosurePayoutDetailsForm } from "./ClosurePayoutDetailsForm";

const CONTACT_PATH = "/contact";

const isInvalidLinkError = (error: unknown): boolean =>
  error instanceof ApiClientError && error.code === CLOSURE_PAYOUT_LINK_INVALID_CODE;

const ScreenMessage = ({ title, children }: { title: string; children: ReactNode }) => {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();

  return (
    <div>
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="font-display text-[28px] font-bold text-foreground outline-none"
      >
        {title}
      </h1>
      {children}
    </div>
  );
};

const InvalidLinkMessage = () => (
  <ScreenMessage title="This link is no longer valid">
    <p className="mt-2.5 text-sm text-muted-foreground">
      A link to send bank details works once and expires after a few days.
    </p>
    <p className="mt-5 text-sm">
      <Link href={CONTACT_PATH} className="font-medium text-foreground underline">
        Contact us
      </Link>
    </p>
  </ScreenMessage>
);

const MissingLinkMessage = () => (
  <ScreenMessage title="Open the link from your email">
    <p className="mt-2.5 text-sm text-muted-foreground">
      This page only works from the button in the email we sent you. If you already used it, the
      link no longer works.
    </p>
    <p className="mt-5 text-sm">
      <Link href={CONTACT_PATH} className="font-medium text-foreground underline">
        Contact us
      </Link>
    </p>
  </ScreenMessage>
);

const DetailsReceivedMessage = () => (
  <ScreenMessage title="We received your bank details">
    <p className="mt-2.5 text-sm text-muted-foreground">
      We will check them before we pay anything. You do not need to do anything else.
    </p>
  </ScreenMessage>
);

const LinkCheckFailedMessage = ({ message, onRetry }: { message: string; onRetry: () => void }) => (
  <div role="alert">
    <h1 className="font-display text-[28px] font-bold text-foreground">
      We couldn&apos;t check this link
    </h1>
    <p className="mt-2.5 text-sm text-muted-foreground">{message}</p>
    <Button type="button" className="mt-6 w-full" onClick={onRetry}>
      Try again
    </Button>
  </div>
);

const LinkCheckLoading = () => (
  <div role="status" aria-live="polite">
    <span className="sr-only">Checking your link</span>
    <Skeleton className="h-8 w-3/4 rounded-lg" />
    <Skeleton className="mt-4 h-11 w-full rounded-lg" />
    <Skeleton className="mt-3 h-11 w-full rounded-lg" />
  </div>
);

export const ClosurePayoutDetailsScreen = () => {
  const token = useLinkTokenFromAddress();
  const link = useClosurePayoutLink(token);
  const submission = useSubmitClosurePayoutDetails(token ?? "");

  if (token === null) return <MissingLinkMessage />;
  if (isInvalidLinkError(link.error) || isInvalidLinkError(submission.error)) {
    return <InvalidLinkMessage />;
  }
  if (submission.isSuccess) return <DetailsReceivedMessage />;
  if (link.isError) {
    return <LinkCheckFailedMessage message={getErrorMessage(link.error)} onRetry={link.refetch} />;
  }
  if (link.isPending) return <LinkCheckLoading />;

  return (
    <div>
      <h1 className="font-display text-[28px] font-bold text-foreground">Send your bank details</h1>
      <p className="mt-2.5 mb-6 text-sm text-muted-foreground">
        We need these to pay the balance from your closed account. We check them before paying.
      </p>
      <ClosurePayoutDetailsForm submission={submission} />
    </div>
  );
};
