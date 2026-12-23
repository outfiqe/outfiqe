import { QrCode } from "../qr-code";

const SLIP_QR_SIZE_PX = 220;
const NO_UNITS = 0;
const SINGLE_UNIT = 1;

export type PickupSlipItem = {
  id: string;
  productName: string;
  sizeLabel: string;
  qty: number;
};

type PickupSlipSheetProps = {
  orderLabel: string;
  pickupCode: string;
  items: PickupSlipItem[];
  className?: string;
};

export const PickupSlipSheet = ({
  orderLabel,
  pickupCode,
  items,
  className,
}: PickupSlipSheetProps) => {
  const totalQty = items.reduce((sum, lineItem) => sum + lineItem.qty, NO_UNITS);

  return (
    <article
      data-print-sheet
      className={["rounded-2xl border border-border p-6 text-black", className]
        .filter(Boolean)
        .join(" ")}
    >
      <p className="text-xs uppercase tracking-widest">Outfiqe pickup slip</p>
      <h1 className="mt-1 text-xl font-bold">Order {orderLabel}</h1>

      <div className="mt-4 flex flex-col items-center">
        <QrCode value={pickupCode} label={`Pickup code ${pickupCode}`} size={SLIP_QR_SIZE_PX} />
        <p className="mt-2 font-mono text-3xl font-bold tracking-widest">{pickupCode}</p>
      </div>

      <p className="mt-4 text-sm font-semibold">
        {totalQty} {totalQty === SINGLE_UNIT ? "item" : "items"} in this bag
      </p>
      <ul className="mt-2 space-y-1 text-sm">
        {items.map(({ id, productName, sizeLabel, qty }) => (
          <li key={id} className="flex justify-between gap-3">
            <span>{productName}</span>
            <span>
              {sizeLabel} × {qty}
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-6 text-xs">
        Put this slip on or in the bag for the Outfiqe rider. They scan the code above before taking
        it.
      </p>
    </article>
  );
};
