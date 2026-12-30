import { PRODUCT_AUDIENCE_LABEL } from "@outfiqe/utils";
import Link from "next/link";

import type { ProductDetail } from "../api/productDetailSchemas";

type LabelledValue = { label: string; value: string | null | undefined };

const toFilledEntries = (entries: LabelledValue[]) =>
  entries.flatMap(({ label, value }) => (value ? [{ label, value }] : []));

const DetailEntries = ({ entries }: { entries: { label: string; value: string }[] }) => (
  <dl className="mt-2 space-y-1.5 text-sm">
    {entries.map(({ label, value }) => (
      <div key={label}>
        <dt className="font-medium text-foreground">{label}</dt>
        <dd className="break-words whitespace-pre-line text-muted-foreground">{value}</dd>
      </div>
    ))}
  </dl>
);

export const ProductInformation = ({ product }: { product: ProductDetail }) => {
  const { description, seller, audience } = product;
  const detailEntries = toFilledEntries([
    { label: "Made for", value: audience ? PRODUCT_AUDIENCE_LABEL[audience] : null },
    { label: "Material", value: product.material },
    { label: "Country of origin", value: product.countryOfOrigin },
    { label: "Care instructions", value: product.careInstructions },
    { label: "Warranty", value: product.warrantyTerms },
    { label: "Manufacturer", value: product.manufacturerName },
  ]);
  const sellerEntries = seller
    ? toFilledEntries([
        { label: "Legal name", value: seller.legalName },
        { label: "Registered address", value: seller.registeredAddress },
        { label: "PAN number", value: seller.panNumber },
        { label: "VAT number", value: seller.vatNumber },
        { label: "Complaints", value: seller.complaintContact },
        { label: "Seller return terms", value: seller.returnTerms },
      ])
    : [];

  return (
    <div className="mt-5 space-y-5">
      {(description || detailEntries.length > 0) && (
        <section aria-labelledby="product-details-heading">
          <h2 id="product-details-heading" className="text-sm font-semibold text-foreground">
            Product details
          </h2>
          {description && (
            <p className="mt-2 text-sm break-words whitespace-pre-line text-muted-foreground">
              {description}
            </p>
          )}
          {detailEntries.length > 0 && <DetailEntries entries={detailEntries} />}
        </section>
      )}
      {sellerEntries.length > 0 && (
        <section aria-labelledby="product-seller-heading">
          <h2 id="product-seller-heading" className="text-sm font-semibold text-foreground">
            Seller
          </h2>
          <DetailEntries entries={sellerEntries} />
        </section>
      )}
      <p className="text-xs text-muted-foreground">
        <Link href="/legal/returns-policy" className="underline underline-offset-2">
          Returns and cancellation policy
        </Link>
      </p>
    </div>
  );
};
