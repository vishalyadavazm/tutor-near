import StudentTests from "@/components/test-series/StudentTests";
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
      <StudentTests initialSubCategory={initialSubCategory} />
    </main>
  );
}
