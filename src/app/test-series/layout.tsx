import type { ReactNode } from "react";
import RequireAuth from "@/components/auth/RequireAuth";
import TestSeriesShell from "@/components/test-series/TestSeriesShell";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <TestSeriesShell>{children}</TestSeriesShell>
    </RequireAuth>
  );
}
