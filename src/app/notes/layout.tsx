import type { ReactNode } from "react";
import RequireAuth from "@/components/auth/RequireAuth";
import NotesShell from "@/components/notes/NotesShell";
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <NotesShell>{children}</NotesShell>
    </RequireAuth>
  );
}
