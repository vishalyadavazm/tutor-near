import SubCategoryManager from "@/components/test-series/SubCategoryManager";
import BackLink from "@/components/common/BackLink";

export default function Page() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <BackLink href="/admin/dashboard" className="mb-5">
        Dashboard
      </BackLink>
      <SubCategoryManager basePath="/admin/test-series" />
    </main>
  );
}
