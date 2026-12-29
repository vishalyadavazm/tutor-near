"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import AccountActions from "@/components/common/AccountActions";
import BackLink from "@/components/common/BackLink";
import { usePermissions } from "@/components/test-series/PermissionsProvider";
import { canManageNote } from "@/lib/notes";

export default function NotesShell({ children }: { children: ReactNode }) {
  const access = usePermissions();
  const path = usePathname();
  const role = access.account?.profile_type?.trim().toLowerCase();
  const dashboard =
    access.account?.is_admin || role === "staff"
      ? "/admin/dashboard"
      : role === "teacher"
        ? "/dashboard"
        : "/student";
  const links = [
    ...(access.can("notes", "read")
      ? [{ href: "/notes", label: "Study notes" }]
      : []),
    ...(canManageNote(access.account, "notes", "create")
      ? [{ href: "/notes/mine", label: "My notes" }]
      : []),
    ...(access.can("note_category", "read")
      ? [{ href: "/notes/categories", label: "Categories" }]
      : []),
    ...(access.can("notes", "read")
      ? [{ href: "/notes/sub-categories", label: "Subcategories" }]
      : []),
    ...(access.account?.is_admin
      ? [{ href: "/notes/settings", label: "Upload settings" }]
      : []),
  ];
  return (
    <div className="min-h-screen bg-[#F5F7FB] text-brand-navy">
      <header className="sticky top-0 z-40 border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 py-3 sm:px-6">
          <Link href={dashboard} className="text-lg font-bold tracking-tight">
            Tutor<span className="text-brand-orange">Near</span>
          </Link>
          <AccountActions className="ml-auto" />
          <nav
            aria-label="Notes navigation"
            className="flex w-full gap-1 overflow-x-auto border-t border-gray-100 pt-2 text-sm"
          >
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={path === link.href ? "page" : undefined}
                className={`shrink-0 rounded-lg px-3 py-2 font-medium ${path === link.href ? "bg-orange-50 text-brand-orange" : "text-gray-500 hover:bg-gray-50"}`}
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <BackLink href={dashboard} className="mb-5">
          Dashboard
        </BackLink>
        {children}
      </main>
    </div>
  );
}
