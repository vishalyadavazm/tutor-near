import api from "@/lib/axios";
import { API } from "@/constants/api";
import {
  questionPayload,
  type QuestionDraft,
  type TestCategory,
  type TestSubCategory,
  type TestSeries,
  type TestQuestion,
  type TestPage,
} from "@/lib/test-series";

export type TestKind = "categories" | "sub-categories" | "series" | "questions";
export type TestRecords = {
  categories: TestCategory;
  "sub-categories": TestSubCategory;
  series: TestSeries;
  questions: TestQuestion;
};
export interface TestListQuery {
  page?: number;
  filter?: string;
  sort?: string;
  per_page?: number;
}
const endpoints = {
  categories: API.TEST_CATEGORIES,
  "sub-categories": API.TEST_SUB_CATEGORIES,
  series: API.TEST_SERIES,
  questions: API.TEST_QUESTIONS,
};

function recordId(id: number): number {
  if (!Number.isSafeInteger(id) || id < 1)
    throw new Error("Invalid record ID.");
  return id;
}

export function testFilter(field: string, query: string): string {
  const value = query.trim();
  if (/[:,]/.test(value)) throw new Error("Search without commas or colons.");
  return value ? `${field}:contains:${value}` : "";
}

export async function getTestPage<K extends TestKind>(
  kind: K,
  query: TestListQuery,
  signal?: AbortSignal,
): Promise<TestPage<TestRecords[K]>> {
  const response = await api.get<TestPage<TestRecords[K]>>(endpoints[kind], {
    params: {
      page: 1,
      per_page: 10,
      sort:
        kind === "questions"
          ? "order,id"
          : kind === "sub-categories"
            ? "order,name,id"
            : "-id",
      ...query,
    },
    signal,
  });
  if (!Array.isArray(response.data.data) || !response.data.info)
    throw new Error("Unexpected test list response.");
  return response.data;
}

export async function getTestRecord<K extends TestKind>(
  kind: K,
  id: number,
  signal?: AbortSignal,
): Promise<TestRecords[K]> {
  const response = await api.get<{ data: TestRecords[K] }>(
    `${endpoints[kind]}/${recordId(id)}`,
    { signal },
  );
  if (!response.data.data || Array.isArray(response.data.data))
    throw new Error("Unexpected test record response.");
  return response.data.data;
}

export async function saveTestRecord(
  kind: "categories" | "sub-categories" | "series",
  payload: object,
  id?: number,
): Promise<void> {
  if (id) await api.patch(`${endpoints[kind]}/${recordId(id)}`, payload);
  else await api.post(endpoints[kind], payload);
}

/** Fetch all bounded pages for dropdowns. Omit ownerId only for browsing or Admin. */
export async function getTestSubCategories(
  options: { ownerId?: number; categoryId?: number; activeOnly?: boolean } = {},
  signal?: AbortSignal,
): Promise<TestSubCategory[]> {
  const filter = [
    options.ownerId !== undefined
      ? `created_by:eq:${recordId(options.ownerId)}`
      : "",
    options.categoryId !== undefined
      ? `category:eq:${recordId(options.categoryId)}`
      : "",
    options.activeOnly ? "is_active:eq:true" : "",
  ]
    .filter(Boolean)
    .join(",");
  const records: TestSubCategory[] = [];
  for (let page = 1; ; page += 1) {
    const result = await getTestPage(
      "sub-categories",
      {
        page,
        per_page: 100,
        sort: "order,name,id",
        ...(filter ? { filter } : {}),
      },
      signal,
    );
    records.push(
      ...result.data.filter(
        (item) =>
          (options.ownerId === undefined ||
            item.created_by?.id === options.ownerId) &&
          (options.categoryId === undefined ||
            item.category.id === options.categoryId) &&
          (!options.activeOnly || item.is_active),
      ),
    );
    if (!result.info.more_records || !result.data.length) return records;
  }
}

export async function saveQuestion(
  draft: QuestionDraft,
  id?: number,
): Promise<void> {
  const body = questionPayload(draft);
  // Let the browser set the multipart boundary; override the JSON client default.
  const config =
    body instanceof FormData
      ? { headers: { "Content-Type": undefined } }
      : undefined;
  if (id)
    await api.patch(`${endpoints.questions}/${recordId(id)}`, body, config);
  else await api.post(endpoints.questions, body, config);
}

export async function deleteTestRecord(
  kind: TestKind,
  id: number,
): Promise<void> {
  await api.delete(`${endpoints[kind]}/${recordId(id)}`);
}

export async function getActiveTestCategories(
  signal?: AbortSignal,
): Promise<TestCategory[]> {
  const records: TestCategory[] = [];
  for (let page = 1; ; page += 1) {
    const response = await getTestPage(
      "categories",
      { page, per_page: 100, sort: "name,id", filter: "is_active:eq:true" },
      signal,
    );
    records.push(...response.data);
    if (!response.info.more_records || !response.data.length) return records;
  }
}
