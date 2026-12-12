"use client";

import Link from "next/link";
import AccountActions from "./AccountActions";
import { useAccountDisplay } from "@/components/auth/AccountProvider";

export default function AccountHeader() {
  const account = useAccountDisplay();
  return (
    <header className="sticky top-0 z-40 border-b border-gray-200 bg-white">
      <nav aria-label="Account navigation" className="mx-auto flex min-h-16 max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <Link href={account.dashboardHref} className="text-lg font-bold text-brand-navy">
          Tutor<span className="text-brand-orange">Near</span>
        </Link>
        <AccountActions />
      </nav>
    </header>
  );
}
