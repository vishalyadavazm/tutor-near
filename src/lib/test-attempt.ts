import type { QuestionOption, TestRef } from "./test-series";

export function attemptRoutes(profileType?: string) {
  const catalog =
    profileType?.trim().toLowerCase() === "teacher"
      ? "/test-series"
      : "/student/test-series";
  return { catalog, attempts: `${catalog}/attempts` };
}

export type AttemptStatus = "in_progress" | "submitted" | "time_up";
export interface AttemptQuestion {
  id: number;
  text: string;
  image: string | null;
  answer_type: "single" | "multiple";
  marks: string | number;
  negative_marks: string | number;
  order: number;
  options: QuestionOption[];
  selected_options: number[];
  explanation?: string;
  result?: "correct" | "wrong" | "skipped";
  marks_awarded?: string | number;
}
export interface AttemptSummary {
  id: number;
  attempt_number?: number;
  is_first_attempt?: boolean;
  already_attempted?: boolean;
  test_series: TestRef;
  user: TestRef;
  user_name?: string | null;
  user_email?: string | null;
  status: AttemptStatus;
  is_mine?: boolean;
  can_open?: boolean;
  started_at: string;
  ends_at: string | null;
  submitted_at: string | null;
  remaining_seconds: number | null;
  score: string | number | null;
  total_marks: string | number | null;
  correct_count: number | null;
  wrong_count: number | null;
  skipped_count: number | null;
  rank: number | null;
  total_ranked: number;
}
export interface TestAttempt extends AttemptSummary {
  duration_minutes: number | null;
  questions: AttemptQuestion[];
}
export interface SavedAnswer {
  status: "saved";
  remaining_seconds: number | null;
}

export function isReattempt(
  attempt: Pick<
    AttemptSummary,
    "attempt_number" | "is_first_attempt" | "already_attempted"
  >,
): boolean {
  return (
    (attempt.attempt_number ?? 1) > 1 ||
    attempt.is_first_attempt === false ||
    attempt.already_attempted === true
  );
}

export function attemptFinished(
  attempt: Pick<AttemptSummary, "status">,
): boolean {
  return attempt.status === "submitted" || attempt.status === "time_up";
}
export function secondsRemaining(
  seconds: number | null,
  receivedAt: number,
  now: number,
): number | null {
  return seconds === null
    ? null
    : Math.max(0, Math.ceil(seconds - Math.max(0, now - receivedAt) / 1000));
}
export function formatRemaining(seconds: number): string {
  const value = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(value / 3600) ? `${Math.floor(value / 3600)}:` : ""}${String(Math.floor(value / 60) % 60).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}
export function nextSelection(
  question: AttemptQuestion,
  selected: number[],
  optionId: number,
): number[] {
  if (!question.options.some((option) => option.id === optionId))
    throw new Error("This option does not belong to the question.");
  return question.answer_type === "single"
    ? [optionId]
    : selected.includes(optionId)
      ? selected.filter((id) => id !== optionId)
      : [...selected, optionId];
}

/** Serialize submission after any answer already in flight; coalesce repeated submits. */
export function createAttemptWriter(api: {
  save: (
    attempt: number,
    question: number,
    options: number[],
  ) => Promise<SavedAnswer>;
  submit: (attempt: number) => Promise<TestAttempt>;
}) {
  let saving: Promise<SavedAnswer> | null = null;
  let submitting: Promise<TestAttempt> | null = null;
  return {
    save(attempt: number, question: number, options: number[]) {
      if (saving || submitting)
        return Promise.reject(
          new Error("Wait for the current answer to finish saving."),
        );
      const request = api.save(attempt, question, options);
      saving = request;
      return request.finally(() => {
        if (saving === request) saving = null;
      });
    },
    submit(attempt: number) {
      if (submitting) return submitting;
      const request = (async () => {
        if (saving) {
          try {
            await saving;
          } catch {
            /* The server scores only successfully saved answers. */
          }
        }
        return api.submit(attempt);
      })();
      submitting = request;
      return request.finally(() => {
        if (submitting === request) submitting = null;
      });
    },
  };
}
