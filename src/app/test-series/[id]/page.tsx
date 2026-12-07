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
  return <SeriesDetail id={Number(id)} />;
}
