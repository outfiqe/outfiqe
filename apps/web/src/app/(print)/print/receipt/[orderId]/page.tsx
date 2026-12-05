import type { Metadata } from "next";

import { OrderReceiptView } from "@/features/orders/components/OrderReceiptView";

import { requireAuthedSession } from "../../../../(dashboard)/requireDashboardSession";

export const metadata: Metadata = { title: "Order receipt", robots: { index: false } };

type ReceiptPageProps = {
  params: Promise<{ orderId: string }>;
};

const ReceiptPage = async ({ params }: ReceiptPageProps) => {
  const { orderId } = await params;
  await requireAuthedSession(`/print/receipt/${orderId}`);

  return (
    <main className="mx-auto max-w-2xl px-4 py-6">
      <OrderReceiptView orderId={orderId} />
    </main>
  );
};

export default ReceiptPage;
