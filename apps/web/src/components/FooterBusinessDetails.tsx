import { getBusinessDetailsServer } from "@/features/business-details/api/businessDetailsServer";
import { BusinessDetailList } from "@/features/business-details/components/BusinessDetailList";
import { groupBusinessDetails } from "@/features/business-details/utils/groupBusinessDetails";

export const FooterBusinessDetails = async () => {
  const { companyRows, grievanceRows } = groupBusinessDetails(await getBusinessDetailsServer());
  if (companyRows.length === 0 && grievanceRows.length === 0) return null;

  return (
    <div className="flex flex-col gap-4 text-xs md:flex-row md:gap-12">
      {companyRows.length > 0 && (
        <section aria-label="Company details">
          <BusinessDetailList rows={companyRows} />
        </section>
      )}
      {grievanceRows.length > 0 && (
        <section aria-label="Grievance officer">
          <p className="mb-1 font-semibold text-foreground">Grievance officer</p>
          <BusinessDetailList rows={grievanceRows} />
        </section>
      )}
    </div>
  );
};
