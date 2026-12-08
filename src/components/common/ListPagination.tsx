"use client";

import { pageSummary, type PageMetadata } from "@/lib/pagination";

export default function ListPagination({
  page,
  perPage,
  moreRecords,
  totalRecords,
  count,
  busy = false,
  onPage,
  label = "List pages",
  noun = "entries",
  className = "mt-5 rounded-xl border border-gray-200 bg-white px-4 py-3",
}: PageMetadata & {
  count?: number;
  busy?: boolean;
  onPage: (page: number) => void;
  label?: string;
  noun?: string;
  className?: string;
}) {
  const summary = pageSummary(
    { page, perPage, moreRecords, totalRecords },
    count,
  );
  const button =
    "rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <nav
      aria-label={label}
      className={`flex flex-wrap items-center justify-between gap-3 ${className}`}
    >
      <button
        type="button"
        disabled={busy || page <= 1}
        className={button}
        onClick={() => onPage(page - 1)}
      >
        Previous
      </button>
      <div
        role="status"
        className="text-center text-xs leading-5 text-gray-500"
      >
        {busy ? (
          "Loading…"
        ) : (
          <>
            <p>{summary.pageLabel}</p>
            {summary.rangeLabel && (
              <p>
                {summary.rangeLabel} {noun}
              </p>
            )}
          </>
        )}
      </div>
      <button
        type="button"
        disabled={busy || !summary.hasNext}
        className={button}
        onClick={() => onPage(page + 1)}
      >
        Next
      </button>
    </nav>
  );
}
