import { CRM_BENEFITS, CRM_FEATURE_KEYS, type CrmFeature } from "../constants/crmBenefits";

const BenefitCards = ({
  features,
  label,
  headingLevel: Heading,
}: {
  features: readonly CrmFeature[];
  label: string;
  headingLevel: "h2" | "h3";
}) => (
  <ul className="grid gap-3 sm:grid-cols-2" aria-label={label}>
    {features.map((feature) => (
      <li key={feature} className="rounded-xl border border-border bg-card p-4">
        <Heading className="font-semibold text-foreground">{CRM_BENEFITS[feature].title}</Heading>
        <p className="mt-1 text-sm text-muted-foreground">{CRM_BENEFITS[feature].description}</p>
      </li>
    ))}
  </ul>
);

export const CrmBenefitList = ({ featuredFeature }: { featuredFeature?: CrmFeature }) => {
  if (!featuredFeature) {
    return (
      <div className="mt-6">
        <BenefitCards features={CRM_FEATURE_KEYS} label="What the CRM includes" headingLevel="h2" />
      </div>
    );
  }

  const { title, description } = CRM_BENEFITS[featuredFeature];
  return (
    <>
      <section
        aria-labelledby="crm-featured-benefit"
        className="mt-6 rounded-xl border-2 border-primary bg-card p-6"
      >
        <h2 id="crm-featured-benefit" className="font-display text-xl font-bold text-foreground">
          {title}
        </h2>
        <p className="mt-2 text-base text-foreground">{description}</p>
      </section>

      <section aria-labelledby="crm-other-benefits" className="mt-6 space-y-3">
        <h2 id="crm-other-benefits" className="font-semibold text-foreground">
          Also in the CRM
        </h2>
        <BenefitCards
          features={CRM_FEATURE_KEYS.filter((feature) => feature !== featuredFeature)}
          label="Also in the CRM"
          headingLevel="h3"
        />
      </section>
    </>
  );
};
