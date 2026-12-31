import { TasteResultsSlot } from "./TasteResultsSlot";

interface TasteSlotPageProps {
  searchParams: Promise<{ category?: string; type?: string; audience?: string }>;
}

const TasteSlotPage = async ({ searchParams }: TasteSlotPageProps) => {
  const { category, type, audience } = await searchParams;

  return <TasteResultsSlot categorySlug={category} typeId={type} audienceParam={audience} />;
};

export default TasteSlotPage;
