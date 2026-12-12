"use client";

import Link from "next/link";
import { useState } from "react";
import { useAccountDisplay } from "@/components/auth/AccountProvider";
import AuthService from "@/services/auth.service";

export default function AccountActions({
  className = "",
  disabled = false,
}: {
  className?: string;
  disabled?: boolean;
}) {
  const account = useAccountDisplay();
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  if (!account.authenticated) return null;
  return (
    <div aria-label="Account controls" className={`flex shrink-0 items-center gap-2 ${className}`}>
      <Link
        href={account.profileHref}
        title={account.name}
        aria-label={`My profile: ${account.name}`}
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : undefined}
        onClick={(event) => {
          if (disabled) event.preventDefault();
        }}
        className={`flex min-w-0 items-center gap-2 rounded-full border border-gray-200 bg-white p-1 pr-2.5 text-brand-navy transition-colors hover:border-orange-200 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2 ${disabled ? "opacity-50" : ""}`}
      >
        <span aria-hidden="true" className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-navy text-xs font-bold text-white">
          {account.initials}
          {account.photo && account.photo !== failedPhoto && (
            <img
              src={account.photo}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
              onError={() => setFailedPhoto(account.photo)}
            />
          )}
        </span>
        <span className="hidden max-w-40 truncate text-sm font-semibold sm:inline">{account.name}</span>
      </Link>
      <button
        type="button"
        disabled={disabled}
        onClick={() => AuthService.logout()}
        className="rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-xs font-medium text-gray-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 sm:px-3"
      >
        Logout
      </button>
    </div>
  );
}
