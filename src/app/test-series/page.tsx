import SeriesList from "@/components/test-series/SeriesList";
import { parseTestFilterId } from "@/lib/test-catalog";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ sub_category?: string | string[] }>;
}) {
  const initialSubCategory = parseTestFilterId(
    (await searchParams).sub_category,
  );
  return (
    <main>
      <SeriesList initialSubCategory={initialSubCategory} />
    </main>
  );
}
