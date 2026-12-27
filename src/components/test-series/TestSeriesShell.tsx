"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { getRole, subscribeToRoleChanges } from "@/utils/auth";
import { usePermissions } from "./PermissionsProvider";
import AccountActions from "@/components/common/AccountActions";
import BackLink from "@/components/common/BackLink";
import { attemptRoutes } from "@/lib/test-attempt";

export default function TestSeriesShell({ children }: { children: ReactNode }) {
  const access = usePermissions();
  const role = useSyncExternalStore(
    subscribeToRoleChanges,
    getRole,
    () => null,
  );
  const dashboard =
    role === "admin" || role === "staff"
      ? "/admin/dashboard"
      : role === "teacher"
        ? "/dashboard"
        : "/student";
  const student = role === "student";
  const participant = student || role === "teacher";
  const routes = attemptRoutes(role ?? undefined);
  const pathname = usePathname().replace(/\/+$/, "");
  if (/^\/(?:student\/)?test-series\/attempts\/\d+$/.test(pathname))
    return <>{children}</>;

  const links = [
    {
      href: student ? "/student/test-series" : "/test-series",
      label: role === "teacher" ? "Browse all tests" : "Test series",
      active:
        ["/test-series", "/student/test-series"].includes(pathname) ||
        /^\/test-series\/\d+$/.test(pathname),
    },
    ...(role === "teacher" && access.can("test_series", "read")
      ? [{ href: "/test-series/mine", label: "My test series" }]
      : []),
    ...(participant && access.can("test_attempt", "read")
      ? [{ href: routes.attempts, label: "My attempts" }]
      : []),
    { href: "/test-series/saved", label: "Saved tests" },
    { href: "/test-series/feedback", label: "Test feedback" },
    ...(!student &&
    (access.can("test_sub_category", "read") ||
      access.can("test_sub_category", "create"))
      ? [{ href: "/test-series/sub-categories", label: "Subcategories" }]
      : []),
    ...(!student &&
    (access.can("test_category", "read") ||
      access.can("test_category", "create"))
      ? [{ href: "/test-series/categories", label: "Categories" }]
      : []),
  ];
  return (
    <div className="min-h-screen bg-[#F5F7FB] text-gray-900">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 px-4 sm:px-6 xl:flex-nowrap">
          <Link
            href={dashboard}
            className="shrink-0 py-4 text-lg font-bold tracking-tight text-brand-navy"
          >
            Tutor<span className="text-brand-orange">Near</span>
          </Link>
          <nav
            aria-label="Test Series navigation"
            className="order-last -mx-1 flex w-[calc(100%+0.5rem)] min-w-0 gap-1 overflow-x-auto whitespace-nowrap border-t border-slate-100 py-2 text-sm font-medium xl:order-none xl:mx-0 xl:w-auto xl:flex-1 xl:border-0 xl:py-3 xl:pl-2"
          >
            {links.map((link) => {
              const active =
                "active" in link ? link.active : pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`shrink-0 rounded-lg px-3 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-orange ${active ? "bg-orange-50 font-semibold text-brand-orange" : "text-slate-500 hover:bg-slate-50 hover:text-brand-navy"}`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
          <AccountActions className="ml-auto py-3" />
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <BackLink href={dashboard} className="mb-4">
          Dashboard
        </BackLink>
        {children}
      </div>
    </div>
  );
}
