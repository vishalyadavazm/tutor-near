import api from "@/lib/axios";
import { API } from "@/constants/api";
import type { TestPage } from "@/lib/test-series";
import {
  feedbackTypes,
  type FeedbackInput,
  type FeedbackStatus,
  type SavedTest,
  type TestFeedback,
  type TestReview,
} from "@/lib/test-community";

function id(value: number): number {
  if (!Number.isSafeInteger(value) || value < 1)
    throw new Error("Invalid test or record ID.");
  return value;
}
function text(value: string, label: string, required = false): string {
  const result = value.trim();
  if ((required && !result) || result.length > 2000)
    throw new Error(
      `${label} ${!result ? "is required" : "must be 2000 characters or fewer"}.`,
    );
  return result;
}
function feedbackBody(input: FeedbackInput) {
  if (!feedbackTypes.some((type) => type.value === input.type))
    throw new Error("Choose a feedback type.");
  return {
    type: input.type,
    message: text(input.message, "Message", true),
    ...(input.question !== undefined
      ? { question: input.question === null ? null : id(input.question) }
      : {}),
  };
}
async function list<T>(
  endpoint: string,
  page: number,
  filter?: string,
  signal?: AbortSignal,
): Promise<TestPage<T>> {
  const res = await api.get<TestPage<T>>(endpoint, {
    params: {
      page: id(page),
      per_page: 10,
      sort: "-id",
      ...(filter ? { filter } : {}),
    },
    signal,
  });
  if (!Array.isArray(res.data.data) || !res.data.info)
    throw new Error("Unexpected list response.");
  return res.data;
}
export async function getTestFeedback(
  page: number,
  options: { testId?: number; status?: FeedbackStatus } = {},
  signal?: AbortSignal,
) {
  if (
    options.status &&
    !["open", "resolved", "rejected"].includes(options.status)
  )
    throw new Error("Invalid feedback status.");
  const filter = [
    options.testId !== undefined ? `test_series:eq:${id(options.testId)}` : "",
    options.status ? `status:eq:${options.status}` : "",
  ]
    .filter(Boolean)
    .join(",");
  return list<TestFeedback>(API.TEST_FEEDBACK, page, filter, signal);
}
export async function createTestFeedback(
  testId: number,
  input: FeedbackInput,
  attemptId?: number,
) {
  await api.post(API.TEST_FEEDBACK, {
    test_series: id(testId),
    ...feedbackBody(input),
    ...(attemptId !== undefined ? { attempt: id(attemptId) } : {}),
  });
}
export async function updateTestFeedback(
  recordId: number,
  input: FeedbackInput,
) {
  await api.patch(`${API.TEST_FEEDBACK}/${id(recordId)}`, feedbackBody(input));
}
export async function replyToTestFeedback(
  recordId: number,
  status: FeedbackStatus,
  reply: string,
) {
  if (!["open", "resolved", "rejected"].includes(status))
    throw new Error("Invalid feedback status.");
  await api.patch(`${API.TEST_FEEDBACK}/${id(recordId)}`, {
    status,
    reply: text(reply, "Reply"),
  });
}
export async function deleteTestFeedback(recordId: number) {
  await api.delete(`${API.TEST_FEEDBACK}/${id(recordId)}`);
}
export function getTestReviews(
  testId: number,
  page: number,
  signal?: AbortSignal,
) {
  return list<TestReview>(
    API.TEST_RATING,
    page,
    `test_series:eq:${id(testId)}`,
    signal,
  );
}
export async function rateTest(testId: number, rating: number, review: string) {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5)
    throw new Error("Choose a rating from 1 to 5.");
  await api.post(API.TEST_RATING, {
    test_series: id(testId),
    rating,
    review: review.trim(),
  });
}
export async function setTestLiked(testId: number, liked: boolean) {
  if (liked) await api.post(API.TEST_LIKES, { test_series: id(testId) });
  else
    await api.delete(API.TEST_LIKES, { params: { test_series: id(testId) } });
}
export async function setTestSaved(testId: number, saved: boolean) {
  if (saved) await api.post(API.TEST_SAVED, { test_series: id(testId) });
  else
    await api.delete(API.TEST_SAVED, { params: { test_series: id(testId) } });
}
export function getSavedTests(page: number, signal?: AbortSignal) {
  return list<SavedTest>(API.TEST_SAVED, page, undefined, signal);
}
export async function removeSavedTest(savedRecordId: number) {
  await api.delete(`${API.TEST_SAVED}/${id(savedRecordId)}`);
}
