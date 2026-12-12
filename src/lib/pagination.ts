export interface PageMetadata {
  page: number;
  perPage: number;
  moreRecords: boolean;
  totalRecords: number | null;
}

export function pageNumbers(
  page: number,
  pages: number | null,
): (number | "gap-start" | "gap-end")[] {
  if (pages === null || !Number.isSafeInteger(pages) || pages < 1) return [];
  const current = Math.min(
    pages,
    Math.max(1, Number.isSafeInteger(page) ? page : 1),
  );
  const range = (start: number, end: number) =>
    Array.from({ length: end - start + 1 }, (_, index) => start + index);
  if (pages <= 7) return range(1, pages);
  if (current <= 4) return [...range(1, 5), "gap-end", pages];
  if (current >= pages - 3) return [1, "gap-start", ...range(pages - 4, pages)];
  return [1, "gap-start", current - 1, current, current + 1, "gap-end", pages];
}

export function pageSummary(
  { page, perPage, totalRecords, moreRecords }: PageMetadata,
  count?: number,
) {
  const total =
    Number.isSafeInteger(totalRecords) &&
    totalRecords !== null &&
    totalRecords >= 0
      ? totalRecords
      : null;
  const size = Number.isSafeInteger(perPage) && perPage > 0 ? perPage : 10;
  const current = Number.isSafeInteger(page) && page > 0 ? page : 1;
  const pages = total === null ? null : Math.max(1, Math.ceil(total / size));
  const offset = (current - 1) * size;
  const visible =
    count ??
    (total === null ? null : Math.min(size, Math.max(0, total - offset)));
  const first = visible && (total === null || offset < total) ? offset + 1 : 0;
  const last =
    first && visible
      ? total === null
        ? offset + visible
        : Math.min(total, offset + visible)
      : 0;
  return {
    first,
    last,
    total,
    pages,
    hasNext: pages === null ? moreRecords : current < pages,
    pageLabel: `Page ${current}${pages === null ? "" : ` of ${pages}`}`,
    rangeLabel:
      visible === null
        ? null
        : `Showing ${first}–${last}${total === null ? "" : ` of ${total}`}`,
  };
}
