"use client";

import AccountActions from "@/components/common/AccountActions";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAdminAccount } from "@/components/admin/useAdminAccount";

const sections: Record<string, string> = {
  "/admin/permissions": "Permissions",
  "/admin/test-categories": "Test Categories",
  "/admin/test-series": "Test Series",
  "/admin/test-feedback": "Test feedback",
  "/admin/dashboard": "Administration",
  "/admin/staff": "Staff management",
  "/admin/teachers": "Teacher verification",
  "/admin/enquiries": "Enquiry management",
  "/admin/enquiry-statuses": "Enquiry statuses",
  "/admin/courses": "Courses management",
  "/admin/teaching-modes": "Teaching modes management",
  "/admin/qualifications": "Qualifications management",
  "/admin/profile": "My profile",
};

export default function AdminHeader() {
  const pathname = usePathname().replace(/\/+$/, "");
  const { roleLabel } = useAdminAccount();

  return (
    <header className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center gap-2 px-4 py-3 sm:gap-4 sm:px-6 lg:px-8">
        <Link href="/admin/dashboard" className="shrink-0 text-lg font-extrabold tracking-tight text-brand-navy">
          Tutor<span className="text-brand-orange">Near</span>
          <span className="ml-2 hidden text-sm font-medium text-gray-500 sm:inline">
            {roleLabel === "Staff" ? "Staff" : "Admin"}
          </span>
        </Link>
        <span className="hidden rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700 lg:inline">
            {sections[pathname] || (pathname.startsWith("/admin/test-series/") ? "Test details" : pathname.startsWith("/admin/enquiries/") ? "Enquiry details" : "Administration")}
        </span>
        <AccountActions className="ml-auto" />
      </div>
    </header>
  );
}
