import { notFound } from "next/navigation";
import AttemptPlayer from "@/components/test-series/AttemptPlayer";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id) < 1)
    notFound();
  return <AttemptPlayer id={Number(id)} />;
}
