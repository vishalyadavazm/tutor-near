import { notFound } from "next/navigation";
import SeriesDetail from "@/components/test-series/SeriesDetail";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id) < 1)
    notFound();
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <SeriesDetail id={Number(id)} basePath="/admin/test-series" />
    </main>
  );
}
