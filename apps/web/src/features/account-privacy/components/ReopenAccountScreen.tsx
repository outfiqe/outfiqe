"use client";

import { Button, FormBanner } from "@outfiqe/design-system";
import { ACCOUNT_REOPEN_WINDOW_DAYS } from "@outfiqe/utils";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { useFocusOnMount } from "@/shared/hooks/useFocusOnMount";

import { useReopenAccount } from "../hooks/useReopenAccount";

const REOPEN_LINK_INVALID_CODE = "REOPEN_LINK_INVALID";

const ReopenOutcome = ({
  title,
  description,
  linkLabel,
  linkHref,
}: {
  title: string;
  description: string;
  linkLabel: string;
  linkHref: string;
}) => {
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
      <p className="mt-2.5 text-sm text-muted-foreground">{description}</p>
      <p className="mt-5 text-sm">
        <Link href={linkHref} className="font-medium text-foreground underline">
          {linkLabel}
        </Link>
      </p>
    </div>
  );
};

export const ReopenAccountScreen = () => {
  const token = useSearchParams().get("token");
  const reopen = useReopenAccount();
  const isLinkInvalid = !token || reopen.error?.code === REOPEN_LINK_INVALID_CODE;

  if (reopen.isSuccess) {
    return (
      <ReopenOutcome
        title="Your account is open again"
        description="You can sign in as before."
        linkLabel="Sign in"
        linkHref="/login"
      />
    );
  }

  if (isLinkInvalid) {
    return (
      <ReopenOutcome
        title="This link no longer works"
        description={`A reopen link works once, for ${ACCOUNT_REOPEN_WINDOW_DAYS} days after the account is closed.`}
        linkLabel="Contact us"
        linkHref="/contact"
      />
    );
  }

  return (
    <div>
      <h1 className="font-display text-[28px] font-bold text-foreground">Reopen your account</h1>
      <p className="mt-2.5 text-sm text-muted-foreground">
        Press the button to open your account again.
      </p>
      {reopen.error && <FormBanner className="mt-4">{reopen.error.message}</FormBanner>}
      <Button
        type="button"
        className="mt-6 w-full"
        disabled={reopen.isPending}
        isLoading={reopen.isPending}
        onClick={() => reopen.mutate(token)}
      >
        Reopen my account
      </Button>
    </div>
  );
};
