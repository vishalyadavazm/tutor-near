"use client";

import Link from "next/link";
import { FiBookOpen, FiGrid, FiLock, FiArrowRight } from "react-icons/fi";
import { PermissionError, usePermissions } from "./PermissionsProvider";

export function MyTestSeriesLink({ sidebar = false }: { sidebar?: boolean }) {
  const access = usePermissions();
  if (
    access.account?.profile_type?.trim().toLowerCase() !== "teacher" ||
    !access.can("test_series", "read")
  )
    return null;
  return (
    <Link
      href="/test-series/mine"
      className={
        sidebar
          ? "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-gray-600 hover:bg-orange-50 hover:text-brand-orange"
          : "inline-flex items-center gap-2 rounded-lg border border-orange-100 bg-orange-50 px-3 py-2 text-xs font-semibold text-brand-orange hover:bg-orange-100"
      }
    >
      <FiBookOpen className="h-4 w-4" aria-hidden="true" />
      My test series
    </Link>
  );
}

export function BrowseTestSeriesLink({
  sidebar = false,
}: {
  sidebar?: boolean;
}) {
  const access = usePermissions();
  if (
    access.account?.profile_type?.trim().toLowerCase() !== "teacher" ||
    !access.can("test_series", "read")
  )
    return null;
  return (
    <Link
      href="/test-series"
      className={
        sidebar
          ? "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-gray-600 hover:bg-orange-50 hover:text-brand-orange"
          : "inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-600 hover:border-orange-200 hover:text-brand-orange"
      }
    >
      <FiGrid className="h-4 w-4" aria-hidden="true" />
      Browse all tests
    </Link>
  );
}

export function TestSeriesLink({ dashboard = false }: { dashboard?: boolean }) {
  const access = usePermissions();
  const student = ["student", "parent"].includes(
    access.account?.profile_type?.toLowerCase() ?? "",
  );
  if (
    student
      ? !access.can("test_series", "read")
      : !access.can("test_series", "read") &&
        !access.can("test_series", "create")
  )
    return null;
  return (
    <Link
      href={student ? "/student/test-series" : "/test-series"}
      title="Test Series"
      aria-label="Test Series"
      className={
        dashboard
          ? "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-gray-600 hover:bg-orange-50 hover:text-brand-orange"
          : "inline-flex shrink-0 items-center gap-2 rounded-xl border border-orange-100 bg-orange-50 px-3 py-2 text-xs font-semibold text-brand-orange hover:bg-orange-100"
      }
    >
      <FiBookOpen className="h-4 w-4" />
      <span className={dashboard ? undefined : "hidden sm:inline"}>
        Test Series
      </span>
    </Link>
  );
}

export default function AdminTestLinks() {
  const access = usePermissions();
  if (access.error) return <PermissionError />;
  const links = [
    {
      title: "Study Notes",
      href: "/notes",
      description:
        "Manage study materials, notes categories, publication and download access.",
      icon: FiBookOpen,
      show: access.can("notes", "read") || access.can("notes", "create"),
    },
    {
      title: "Notes Settings",
      href: "/notes/settings",
      description: "Set allowed file formats and upload size limits.",
      icon: FiGrid,
      show: access.account?.is_admin === true,
    },
    {
      title: "Saved Tests",
      href: "/test-series/saved",
      description: "View tests bookmarked to attempt later.",
      icon: FiBookOpen,
      show: !!access.account,
    },
    {
      title: "Test Feedback",
      href: "/admin/test-feedback",
      description:
        "Review reports, reply to users, and resolve issues in tests.",
      icon: FiBookOpen,
      show: access.account?.is_admin === true,
    },
    {
      title: "Permissions",
      href: "/admin/permissions",
      description:
        "Control module access for teachers, staff, students and parents.",
      icon: FiLock,
      show: access.account?.is_admin === true,
    },
    {
      title: "Test Categories",
      href: "/admin/test-categories",
      description:
        "Organise tests into categories such as SSC, Banking and UPSC.",
      icon: FiGrid,
      show:
        access.can("test_category", "read") ||
        access.can("test_category", "create"),
    },
    {
      title: "Test Series",
      href: "/admin/test-series",
      description: "Manage tests, questions, answer keys and publication.",
      icon: FiBookOpen,
      show:
        access.can("test_series", "read") ||
        access.can("test_series", "create"),
    },
    {
      title: "Test Subcategories",
      href: "/admin/test-sub-categories",
      description:
        "Manage exam groups inside categories and organise their tests.",
      icon: FiGrid,
      show:
        access.can("test_sub_category", "read") ||
        access.can("test_sub_category", "create"),
    },
  ];
  return (
    <>
      {links
        .filter((link) => link.show)
        .map(({ title, href, description, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="group rounded-2xl border border-gray-200 bg-white p-6 shadow-sm transition hover:border-orange-200 hover:shadow-md"
          >
            <div className="flex items-start justify-between">
              <span className="rounded-xl bg-orange-50 p-3 text-brand-orange">
                <Icon className="h-6 w-6" />
              </span>
              <FiArrowRight className="h-4 w-4 text-gray-400" />
            </div>
            <h2 className="mt-5 text-lg font-semibold text-brand-navy">
              {title}
            </h2>
            <p className="mt-2 text-sm leading-6 text-gray-500">
              {description}
            </p>
          </Link>
        ))}
    </>
  );
}
