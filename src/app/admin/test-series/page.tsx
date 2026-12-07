import SeriesList from "@/components/test-series/SeriesList";
import BackLink from "@/components/common/BackLink";

export default function Page() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-5">
        <BackLink href="/admin/dashboard">Dashboard</BackLink>
      </div>
      <SeriesList basePath="/admin/test-series" />
    </main>
  );
}
