"use client";

import Link from "next/link";
import { FiFileText } from "react-icons/fi";
import { usePermissions } from "@/components/test-series/PermissionsProvider";
import { canManageNote } from "@/lib/notes";

export default function NotesLink({
  sidebar = false,
  mine = false,
}: {
  sidebar?: boolean;
  mine?: boolean;
}) {
  const access = usePermissions();
  if (
    access.error ||
    !access.can("notes", "read") ||
    (mine && !canManageNote(access.account, "notes", "create"))
  )
    return null;
  return (
    <Link
      href={mine ? "/notes/mine" : "/notes"}
      aria-label={mine ? "My notes" : "Study notes"}
      title={mine ? "My notes" : "Study notes"}
      className={
        sidebar
          ? "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-gray-600 hover:bg-orange-50 hover:text-brand-orange"
          : "inline-flex shrink-0 items-center gap-2 rounded-xl border border-orange-100 bg-orange-50 px-3 py-2 text-xs font-semibold text-brand-orange hover:bg-orange-100"
      }
    >
      <FiFileText aria-hidden="true" className="h-4 w-4" />
      <span className={sidebar ? undefined : "hidden sm:inline"}>
        {mine ? "My notes" : "Study notes"}
      </span>
    </Link>
  );
}
