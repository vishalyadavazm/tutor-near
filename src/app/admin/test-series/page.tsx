import SeriesList from "@/components/test-series/SeriesList";
import BackLink from "@/components/common/BackLink";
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
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-5">
        <BackLink href="/admin/dashboard">Dashboard</BackLink>
      </div>
      <SeriesList
        basePath="/admin/test-series"
        initialSubCategory={initialSubCategory}
      />
    </main>
  );
}
