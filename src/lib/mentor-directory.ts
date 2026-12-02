export const MENTOR_SEARCH_FIELDS = [
  { value: "course", label: "Course", placeholder: "Search courses..." },
  { value: "first_name", label: "First name", placeholder: "Search first names..." },
  { value: "last_name", label: "Last name", placeholder: "Search last names..." },
] as const;

export const MENTOR_LOCATION_FIELDS = [
  { value: "city", label: "City", placeholder: "Search city..." },
  { value: "state", label: "State", placeholder: "Search state..." },
] as const;

export type MentorLocationField = typeof MENTOR_LOCATION_FIELDS[number]["value"];
export type MentorSearchField = typeof MENTOR_SEARCH_FIELDS[number]["value"] | "expertise";
export type MentorSort = "relevant" | "popular" | "exp" | "name";

export const POPULAR_MENTOR_SORT = "-total_likes,id";

export const MENTOR_EXPERIENCE_BUCKETS = [
  { label: "0–2 years", min: 0, max: 2 },
  { label: "3–5 years", min: 3, max: 5 },
  { label: "6–10 years", min: 6, max: 10 },
  { label: "10+ years", min: 10, max: null },
] as const;

export interface MentorDirectoryFilters {
  searchField: MentorSearchField;
  searchText: string;
  city: string;
  locationField?: MentorLocationField;
  courses: string[];
  experience: string;
  sort: MentorSort;
}

export interface MentorDirectoryParams {
  page: number;
  per_page: number;
  sort: string;
  filter?: string;
}

const SORT_FIELDS: Record<MentorSort, string> = {
  relevant: "id",
  popular: POPULAR_MENTOR_SORT,
  exp: "-total_expierence_in_years,id",
  name: "first_name,last_name,id",
};

function filterValue(value: string): string {
  // The API uses commas and colons as syntax and documents no literal escaping.
  if (/[:,]/.test(value)) {
    throw new Error("Search and filter values cannot contain commas or colons.");
  }
  return value;
}

export function buildMentorDirectoryParams(
  filters: MentorDirectoryFilters,
  page = 1,
): MentorDirectoryParams {
  const conditions: string[] = [];
  const search = filters.searchText.trim();
  const city = filters.city.trim();
  if (search) {
    conditions.push(`${filters.searchField}:contains:${filterValue(search)}`);
  }
  if (city) conditions.push(`${filters.locationField ?? "city"}:contains:${filterValue(city)}`);
  for (const course of filters.courses) {
    conditions.push(`course:eq:${filterValue(course)}`);
  }
  const bucket = MENTOR_EXPERIENCE_BUCKETS.find((item) => item.label === filters.experience);
  if (bucket) {
    conditions.push(`total_expierence_in_years:gte:${bucket.min}`);
    if (bucket.max !== null) conditions.push(`total_expierence_in_years:lte:${bucket.max}`);
  }
  return {
    page,
    per_page: 12,
    sort: SORT_FIELDS[filters.sort],
    ...(conditions.length ? { filter: conditions.join(",") } : {}),
  };
}
