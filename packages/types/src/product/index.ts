export type ProductStatus = "PENDING" | "APPROVED" | "REJECTED";

export type PublicProductType = {
  id: string;
  slug: string;
  label: string;
};

export type ProductDisclosureFields = {
  description: string | null;
  material: string | null;
  countryOfOrigin: string | null;
  careInstructions: string | null;
  warrantyTerms: string | null;
  manufacturerName: string | null;
};
