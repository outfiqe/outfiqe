import { ACCOUNT_REOPEN_WINDOW_DAYS } from "@outfiqe/utils";
import Link from "next/link";

export const AccountClosedNotice = () => (
  <div>
    <h1 className="font-display text-[28px] font-bold text-foreground">Your account is closed</h1>
    <p className="mt-2.5 text-sm text-muted-foreground">
      We sent you an email with a button to reopen it. The button works for{" "}
      {ACCOUNT_REOPEN_WINDOW_DAYS} days; after that the closure is permanent.
    </p>
    <p className="mt-5 text-sm">
      <Link href="/" className="font-medium text-foreground underline">
        Back to the shop
      </Link>
    </p>
  </div>
);
