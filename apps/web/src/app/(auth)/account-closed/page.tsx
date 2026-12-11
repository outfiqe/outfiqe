import type { Metadata } from "next";

import { AccountClosedNotice } from "@/features/account-privacy/components/AccountClosedNotice";

export const metadata: Metadata = { title: "Account closed" };

export const dynamic = "force-dynamic";

const AccountClosedPage = () => <AccountClosedNotice />;

export default AccountClosedPage;
