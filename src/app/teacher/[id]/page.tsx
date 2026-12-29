import TeacherPublicProfile from "@/components/teacher/TeacherPublicProfile";

export default async function TeacherProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const initialTab =
    query.tab === "tests"
      ? "tests"
      : query.tab === "notes"
        ? "notes"
        : "overview";
  return (
    <TeacherPublicProfile
      key={`${id}:${initialTab}`}
      teacherId={Number(id)}
      initialTab={initialTab}
    />
  );
}
