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
  const pathname = usePathname();
  if (
    /^\/(?:student\/)?test-series\/attempts\/\d+$/.test(
      pathname.replace(/\/+$/, ""),
    )
  )
    return <>{children}</>;
  return (
    <div className="min-h-screen bg-[#F5F7FB] text-gray-900">
      <header className="border-b border-gray-200 bg-white">
        <nav
          aria-label="Test Series navigation"
          className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center gap-5 px-4 py-3 sm:px-6"
        >
          <Link href={dashboard} className="text-lg font-bold text-brand-navy">
            Tutor<span className="text-brand-orange">Near</span>
          </Link>
          <Link
            href={student ? "/student/test-series" : "/test-series"}
            className={
              pathname === "/test-series/mine"
                ? "text-sm font-medium text-gray-600 hover:text-brand-orange"
                : "text-sm font-semibold text-brand-orange"
            }
          >
            {role === "teacher" ? "Browse all tests" : "Test Series"}
          </Link>
          {role === "teacher" && access.can("test_series", "read") && (
            <Link
              href="/test-series/mine"
              aria-current={
                pathname === "/test-series/mine" ? "page" : undefined
              }
              className={`text-sm font-medium hover:text-brand-orange ${pathname === "/test-series/mine" ? "text-brand-orange" : "text-gray-600"}`}
            >
              My test series
            </Link>
          )}
          {!student &&
            (access.can("test_category", "read") ||
              access.can("test_category", "create")) && (
              <Link
                href="/test-series/categories"
                className="text-sm font-medium text-gray-600 hover:text-brand-orange"
              >
                Categories
              </Link>
            )}
          {participant && access.can("test_attempt", "read") && (
            <Link
              href={routes.attempts}
              className="text-sm font-medium text-gray-600 hover:text-brand-orange"
            >
              My attempts
            </Link>
          )}
          <AccountActions className="ml-auto" />
        </nav>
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
