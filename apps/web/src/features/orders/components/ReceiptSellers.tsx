import type { OrderReceipt } from "@outfiqe/types";

export const ReceiptSellers = ({ sellers }: { sellers: OrderReceipt["sellers"] }) => (
  <section>
    <h2 className="font-semibold">Sold by</h2>
    {sellers.length === 0 ? (
      <p className="text-muted-foreground">No seller details.</p>
    ) : (
      <ul className="mt-1 space-y-2">
        {sellers.map(({ brandName, details }) => (
          <li key={brandName}>
            <span className="font-medium">{brandName}</span>
            {details && (
              <span className="block text-muted-foreground">
                {details.legalName} · {details.registeredAddress} · PAN {details.panNumber}
                {details.vatNumber && ` · VAT ${details.vatNumber}`}
                <span className="block">Complaints: {details.complaintContact}</span>
              </span>
            )}
          </li>
        ))}
      </ul>
    )}
  </section>
);
