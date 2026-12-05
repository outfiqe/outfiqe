import { FormBanner } from "@outfiqe/design-system";
import Link from "next/link";

export const ClosureBlockedNotice = ({ reasonMessages }: { reasonMessages: string[] }) => (
  <FormBanner>
    <p className="font-medium">Your account can&apos;t be closed yet.</p>
    <ul className="mt-1 list-disc pl-5">
      {reasonMessages.map((reasonMessage) => (
        <li key={reasonMessage}>{reasonMessage}</li>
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
