import NotesCatalog from "@/components/notes/NotesCatalog";
import { parseTestFilterId } from "@/lib/test-catalog";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    category?: string | string[];
    sub_category?: string | string[];
  }>;
}) {
  const params = await searchParams;
  return (
    <NotesCatalog
      initialCategory={parseTestFilterId(params.category)}
      initialSubCategory={parseTestFilterId(params.sub_category)}
    />
  );
}
