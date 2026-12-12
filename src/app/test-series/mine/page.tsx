import RequireAuth from "@/components/auth/RequireAuth";
import SeriesList from "@/components/test-series/SeriesList";

export default function MyTestSeriesPage() {
  return (
    <RequireAuth allowedRoles={["teacher"]}>
      <main>
        <SeriesList mineOnly />
      </main>
    </RequireAuth>
  );
}
