import { FiUser } from "react-icons/fi";
import type { TestRef } from "@/lib/test-series";

export default function TestCreator({
  creator,
  className = "",
}: {
  creator?: TestRef | null;
  className?: string;
}) {
  const name = creator?.name?.trim();
  if (!name) return null;
  return (
    <p
      className={`flex min-w-0 items-center gap-1.5 text-xs text-slate-500 ${className}`}
    >
      <FiUser aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      <span className="shrink-0">Created by</span>
      <span className="truncate font-medium text-slate-700" title={name}>
        {name}
      </span>
    </p>
  );
}
