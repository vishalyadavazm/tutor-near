import api from "@/lib/axios";
import { API } from "@/constants/api";
import type {
  SavedAnswer,
  TestAttempt,
  AttemptSummary,
  AttemptStatus,
} from "@/lib/test-attempt";
import type { TestPage } from "@/lib/test-series";

function validId(id: number): number {
  if (!Number.isSafeInteger(id) || id < 1)
    throw new Error("Invalid test or attempt ID.");
  return id;
}
function attemptRecord(value: TestAttempt): TestAttempt {
  if (
    !value ||
    !Number.isSafeInteger(value.id) ||
    value.id < 1 ||
    !["in_progress", "submitted", "time_up"].includes(value.status) ||
    !Array.isArray(value.questions) ||
    !value.user?.id ||
    !value.test_series?.id
  )
    throw new Error("Unexpected test attempt response.");
  if (
    value.questions.some(
      (question) =>
        !Array.isArray(question.options) ||
        !Array.isArray(question.selected_options),
    )
  )
    throw new Error("The attempt contains an incomplete question.");
  if (
    value.status === "in_progress" &&
    value.ends_at &&
    (typeof value.remaining_seconds !== "number" ||
      !Number.isFinite(value.remaining_seconds) ||
      value.remaining_seconds < 0)
  )
    throw new Error("The server did not return a valid remaining test time.");
  return value;
}
export async function getAttempt(
  id: number,
  signal?: AbortSignal,
): Promise<TestAttempt> {
  const res = await api.get<{ data: TestAttempt }>(
    `${API.TEST_ATTEMPTS}/${validId(id)}`,
    { signal },
  );
  const attempt = attemptRecord(res.data.data);
  if (attempt.id !== id)
    throw new Error("The API returned a different test attempt.");
  return attempt;
}
export async function startAttempt(testId: number): Promise<TestAttempt> {
  // The API resumes an unfinished attempt or creates a new practice attempt.
  const response = await api.post<{ data: TestAttempt; attempt_id?: number }>(
    API.TEST_ATTEMPTS,
    { test_series: validId(testId) },
    {
      validateStatus: (status) =>
        status === 200 || status === 201 || status === 409,
    },
  );
  let attempt: TestAttempt;
  if (response.status === 409) {
    // Older backends can return a completed attempt ID instead of a new attempt.
    if (
      !Number.isSafeInteger(response.data.attempt_id) ||
      (response.data.attempt_id ?? 0) < 1
    )
      throw new Error(
        (response.data as { error?: string }).error ||
          "Could not start the test, please try again.",
      );
    attempt = await getAttempt(validId(response.data.attempt_id as number));
  } else attempt = attemptRecord(response.data.data);
  if (attempt.test_series.id !== testId)
    throw new Error("The API returned an attempt for a different test.");
  return attempt;
}
export async function saveAttemptAnswer(
  attemptId: number,
  questionId: number,
  options: number[],
): Promise<SavedAnswer> {
  const unique = [...new Set(options.map(validId))];
  const response = await api.patch<SavedAnswer>(
    `${API.TEST_ATTEMPTS}/${validId(attemptId)}`,
    { question: validId(questionId), options: unique },
  );
  if (
    response.data.status !== "saved" ||
    (response.data.remaining_seconds != null &&
      (!Number.isFinite(response.data.remaining_seconds) ||
        response.data.remaining_seconds < 0))
  )
    throw new Error("Unable to confirm that your answer was saved.");
  return {
    ...response.data,
    remaining_seconds: response.data.remaining_seconds ?? null,
  };
}
export async function submitAttempt(attemptId: number): Promise<TestAttempt> {
  const response = await api.post<{ data: TestAttempt }>(
    `${API.TEST_ATTEMPTS}/${validId(attemptId)}/submit`,
  );
  const attempt = attemptRecord(response.data.data);
  if (attempt.id !== attemptId || attempt.status === "in_progress")
    throw new Error("Unable to confirm test submission. Please retry.");
  return attempt;
}
export async function getMyAttemptPage(
  userId: number,
  page = 1,
  signal?: AbortSignal,
): Promise<TestPage<AttemptSummary>> {
  const response = await api.get<TestPage<AttemptSummary>>(API.TEST_ATTEMPTS, {
    params: {
      page,
      per_page: 10,
      sort: "-id",
      filter: `user:eq:${validId(userId)}`,
    },
    signal,
  });
  if (
    !Array.isArray(response.data.data) ||
    !response.data.info ||
    response.data.data.some((item) => item.user?.id !== userId)
  )
    throw new Error("Unable to load your own test attempts.");
  return response.data;
}

export async function getLeaderboardPage(
  testId: number,
  page = 1,
  status?: AttemptStatus,
  signal?: AbortSignal,
): Promise<TestPage<AttemptSummary>> {
  validId(testId);
  validId(page);
  if (status && !["submitted", "time_up", "in_progress"].includes(status))
    throw new Error("Invalid attempt status.");
  const response = await api.get<TestPage<AttemptSummary>>(API.TEST_ATTEMPTS, {
    params: {
      page,
      per_page: 10,
      sort: "-score,id",
      filter: [
        `test_series:eq:${testId}`,
        "attempt_number:eq:1",
        ...(status ? [`status:eq:${status}`] : []),
      ].join(","),
    },
    signal,
  });
  if (
    !Array.isArray(response.data.data) ||
    !response.data.info ||
    response.data.data.some(
      (item) =>
        (item.attempt_number !== undefined && item.attempt_number !== 1) ||
        item.is_first_attempt === false ||
        item.already_attempted === true ||
        item.test_series?.id !== testId ||
        !item.user?.id ||
        !["submitted", "time_up", "in_progress"].includes(item.status),
    )
  )
    throw new Error("Unable to load this test's leaderboard.");
  return response.data;
}
