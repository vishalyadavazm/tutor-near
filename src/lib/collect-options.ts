import type { TestPage } from "./test-series";

/** Aggregate bounded upstream pages; this runs on the application server. */
export async function collectAllOptions<T extends { id: number }>(
  getPage: (page: number, signal?: AbortSignal) => Promise<TestPage<T>>,
  signal?: AbortSignal,
): Promise<T[]> {
  const records: T[] = [];
  const seen = new Set<number>();
  let nextPage = 1;
  let lastPage: number | undefined;
  while (nextPage <= 100) {
    signal?.throwIfAborted();
    const batchSize = lastPage === undefined ? 1 : Math.min(3, lastPage - nextPage + 1);
    if (batchSize < 1)
      throw new Error("The options API returned an incomplete list. Please retry.");
    const pages = Array.from({ length: batchSize }, (_, index) => nextPage + index);
    const results = await Promise.all(pages.map((page) =>
      getPage(page, signal),
    ));
    signal?.throwIfAborted();
    for (const [index, result] of results.entries()) {
      const page = pages[index];
      if (result.info.page !== undefined && result.info.page !== page)
        throw new Error("The options API returned the wrong page. Please retry.");
      if (!result.data.length) return records;
      const fresh = result.data.filter((item) => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });
      if (!fresh.length)
        throw new Error("The options API repeated a page. Loading stopped; please retry.");
      records.push(...fresh);
      const total = result.info.total_records;
      const knownTotal = typeof total === "number" && Number.isSafeInteger(total) && total >= 0;
      if (result.info.more_records !== true || (knownTotal && seen.size >= total))
        return records;
      const size = result.info.per_page;
      if (knownTotal && Number.isSafeInteger(size) && size > 0 && result.data.length === size) {
        lastPage = Math.ceil(total / size);
        if (lastPage > 100)
          throw new Error("Too many option pages were returned. Loading stopped; please retry.");
      }
    }
    nextPage += batchSize;
  }
  throw new Error("Too many option pages were returned. Loading stopped; please retry.");
}

