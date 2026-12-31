import { getBusinessDetailsServer } from "@/features/business-details/api/businessDetailsServer";
import { BusinessDetailList } from "@/features/business-details/components/BusinessDetailList";
import { groupBusinessDetails } from "@/features/business-details/utils/groupBusinessDetails";

export const FooterBusinessDetails = async () => {
  const { companyRows, grievanceRows } = groupBusinessDetails(await getBusinessDetailsServer());
  if (companyRows.length === 0 && grievanceRows.length === 0) return null;

  return (
    <div className="flex flex-col gap-3 text-xs xl:flex-row xl:gap-8">
      {companyRows.length > 0 && (
        <section aria-label="Company details" className="xl:flex-1">
          <BusinessDetailList rows={companyRows} />
        </section>
      )}
      {grievanceRows.length > 0 && (
        <section aria-label="Grievance officer" className="xl:flex-1">
          <p className="mb-1 font-semibold text-foreground">Grievance officer</p>
          <BusinessDetailList rows={grievanceRows} />
        </section>
      )}
    </div>
  );
};
