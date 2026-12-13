import { FormBanner } from "@outfiqe/design-system";
import Link from "next/link";

import type { ClosureBlocker } from "../utils/closureBlockers";

export const ClosureBlockedNotice = ({ blockers }: { blockers: ClosureBlocker[] }) => (
  <FormBanner>
    <p className="font-medium">Your account can&apos;t be closed yet.</p>
    <ul className="mt-1 list-disc space-y-1 pl-5">
      {blockers.map(({ reason, message, link }) => (
        <li key={reason}>
          {message}
          {link && (
            <>
              {" "}
              <Link href={link.href} className="underline">
                {link.label}
              </Link>
              .
            </>
          )}
        </li>
      ))}
    </ul>
    <p className="mt-2">
      <Link href="/orders" className="underline">
        See your orders
      </Link>{" "}
      or{" "}
      <Link href="/support" className="underline">
        contact support
      </Link>
      .
    </p>
  </FormBanner>
);
