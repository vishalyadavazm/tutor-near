import api from "@/lib/axios";
import { API } from "@/constants/api";
import { createSharedOptions } from "@/lib/shared-options";
import { getAuthSessionIdSnapshot } from "@/utils/auth";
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
  if (kind === "categories" || kind === "sub-categories") dropdowns.invalidate();
}

const dropdowns = createSharedOptions<unknown[]>(async (key, signal) => {
  const { kind, ownerId, categoryId, activeOnly } = JSON.parse(key);
  const response = await api.get<{ data: unknown[] }>(API.TEST_OPTIONS, {
    baseURL: "",
    params: {
      kind,
      ...(ownerId !== undefined ? { owner_id: ownerId } : {}),
      ...(categoryId !== undefined ? { category_id: categoryId } : {}),
      ...(activeOnly ? { active_only: true } : {}),
    },
    signal,
    timeout: 50_000,
  });
  if (!Array.isArray(response.data.data)) throw new Error("Unexpected dropdown response.");
  return response.data.data;
}, getAuthSessionIdSnapshot);

async function collectOptions<K extends "categories" | "sub-categories">(
  kind: K,
  options: { ownerId?: number; categoryId?: number; activeOnly?: boolean },
  signal?: AbortSignal,
): Promise<TestRecords[K][]> {
  return await dropdowns.get(JSON.stringify({
    kind,
    ownerId: options.ownerId,
    categoryId: options.categoryId,
    activeOnly: !!options.activeOnly,
  }), signal) as TestRecords[K][];
}

/** Complete choices for dropdowns; omit ownerId only for browsing or Admin. */
export async function getTestSubCategories(
  options: { ownerId?: number; categoryId?: number; activeOnly?: boolean } = {},
  signal?: AbortSignal,
): Promise<TestSubCategory[]> {
  if (options.ownerId !== undefined) recordId(options.ownerId);
  if (options.categoryId !== undefined) recordId(options.categoryId);
  const records = await collectOptions("sub-categories", options, signal);
  return records.filter(
    (item) =>
      (options.ownerId === undefined || item.created_by?.id === options.ownerId) &&
      (options.categoryId === undefined || item.category.id === options.categoryId) &&
      (!options.activeOnly || item.is_active),
  );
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
  if (kind === "categories" || kind === "sub-categories") dropdowns.invalidate();
}

export async function getActiveTestCategories(
  signal?: AbortSignal,
): Promise<TestCategory[]> {
  return collectOptions(
    "categories",
    { activeOnly: true },
    signal,
  );
}
