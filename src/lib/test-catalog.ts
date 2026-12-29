export interface TestCatalogFilterValue {
  category: string;
  subCategory: string;
  activity: string;
  sort: string;
}
export const defaultTestFilters: TestCatalogFilterValue = {
  category: "",
  subCategory: "",
  activity: "",
  sort: "-id",
};
export function parseTestFilterId(value: unknown): string {
  return typeof value === "string" &&
    /^\d+$/.test(value) &&
    Number.isSafeInteger(Number(value)) &&
    Number(value) > 0
    ? String(Number(value))
    : "";
}
export function testCatalogConditions(value: TestCatalogFilterValue): string[] {
  return [
    parseTestFilterId(value.category)
      ? `category:eq:${parseTestFilterId(value.category)}`
      : "",
    parseTestFilterId(value.subCategory)
      ? `sub_category:eq:${parseTestFilterId(value.subCategory)}`
      : "",
    ["is_saved", "is_liked", "is_attempted"].includes(value.activity)
      ? `${value.activity}:eq:true`
      : "",
  ].filter(Boolean);
}
export function testCatalogSort(value: string): string {
  return ["-id", "-average_rating,id", "-total_likes,id", "name,id"].includes(
    value,
  )
    ? value
    : "-id";
}
