import Link from "next/link";
import { FiArrowUpRight, FiUser } from "react-icons/fi";
import type { TestCreatorRef } from "@/lib/test-series";

export default function TestCreator({
  creator,
  className = "",
  profileTab = "tests",
}: {
  creator?: TestCreatorRef | null;
  className?: string;
  profileTab?: "tests" | "notes";
}) {
  if (!creator) return null;
  const fullName = [creator.first_name?.trim(), creator.last_name?.trim()]
    .filter(Boolean)
    .join(" ");
  const profileType = creator.profile_type?.trim();
  const name = fullName || profileType || "Creator";
  const teacher =
    profileType?.toLowerCase() === "teacher" &&
    Number.isSafeInteger(creator.id) &&
    creator.id > 0;
  return (
    <p
      className={`flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-500 ${className}`}
    >
      <FiUser aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      <span className="shrink-0">Created by</span>
      <span
        className="max-w-full truncate font-medium text-slate-700"
        title={name}
      >
        {name}
      </span>
      {fullName && profileType && (
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
          {profileType}
        </span>
      )}
      {teacher && (
        <Link
          href={`/teacher/${creator.id}?tab=${profileTab}`}
          aria-label={`View ${name}'s teacher profile`}
          className="inline-flex shrink-0 items-center gap-0.5 rounded font-medium text-brand-orange hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
        >
          View profile <FiArrowUpRight aria-hidden="true" className="h-3 w-3" />
        </Link>
      )}
    </p>
  );
}
