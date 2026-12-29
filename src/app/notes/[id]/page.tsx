import NoteDetail from "@/components/notes/NoteDetail";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <NoteDetail key={id} id={Number(id)} />;
}
