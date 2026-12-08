export interface PageMetadata {
  page: number;
  perPage: number;
  moreRecords: boolean;
  totalRecords: number | null;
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
