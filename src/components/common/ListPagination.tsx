"use client";

import { pageNumbers, pageSummary, type PageMetadata } from "@/lib/pagination";

export default function ListPagination({
  page,
  perPage,
  moreRecords,
  totalRecords,
  count,
  busy = false,
  disabled = false,
  onPage,
  label = "List pages",
  noun = "entries",
  className = "mt-5 rounded-xl border border-gray-200 bg-white px-4 py-3",
}: PageMetadata & {
  count?: number;
  busy?: boolean;
  disabled?: boolean;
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
    "inline-flex min-h-9 min-w-9 items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40";
  const neutral = `${button} border-gray-200 bg-white text-gray-700 hover:border-orange-200 hover:bg-orange-50`;
  const blocked = busy || disabled;
  const numbers = pageNumbers(page, summary.pages);
  function go(target: number) {
    if (
      blocked ||
      !Number.isSafeInteger(target) ||
      target < 1 ||
      target === page ||
      (summary.pages !== null && target > summary.pages)
    )
      return;
    onPage(target);
  }
  return (
    <nav
      aria-label={label}
      className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-3 ${className}`}
    >
      <div role="status" className="text-xs leading-5 text-gray-500">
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
      <div className="flex max-w-full flex-wrap items-center justify-center gap-1">
        <button
          type="button"
          aria-label="Previous page"
          disabled={blocked || page <= 1}
          className={neutral}
          onClick={() => go(page - 1)}
        >
          <span aria-hidden="true">‹</span>
          <span className="hidden sm:inline">Previous</span>
        </button>
        {numbers.map((item) =>
          typeof item === "number" ? (
            <button
              key={item}
              type="button"
              aria-label={`Go to page ${item}`}
              aria-current={item === page ? "page" : undefined}
              disabled={blocked}
              onClick={() => go(item)}
              className={
                item === page
                  ? `${button} border-brand-orange bg-brand-orange text-white`
                  : neutral
              }
            >
              {item}
            </button>
          ) : (
            <span
              key={item}
              aria-hidden="true"
              className="px-1 text-sm text-gray-400"
            >
              …
            </span>
          ),
        )}
        <button
          type="button"
          aria-label="Next page"
          disabled={blocked || !summary.hasNext}
          className={neutral}
          onClick={() => {
            if (summary.hasNext) go(page + 1);
          }}
        >
          <span className="hidden sm:inline">Next</span>
          <span aria-hidden="true">›</span>
        </button>
      </div>
      {summary.pages !== null && summary.pages > 1 && (
        <form
          key={`${page}:${summary.pages}`}
          aria-label="Jump to page"
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const field = event.currentTarget.elements.namedItem(
              "page",
            ) as HTMLInputElement | null;
            if (field) go(Number(field.value));
          }}
        >
          <label className="flex items-center gap-2 text-xs text-gray-500">
            Go to page
            <input
              name="page"
              aria-label="Page number"
              type="number"
              inputMode="numeric"
              min={1}
              max={summary.pages}
              step={1}
              required
              defaultValue={page}
              disabled={blocked}
              className="h-9 w-16 rounded-lg border border-gray-200 bg-white px-2 text-sm text-gray-900 outline-none focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/15 disabled:opacity-40"
            />
          </label>
          <button type="submit" disabled={blocked} className={neutral}>
            Go
          </button>
        </form>
      )}
    </nav>
  );
}
