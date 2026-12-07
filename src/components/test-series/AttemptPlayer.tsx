"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  attemptFinished,
  createAttemptWriter,
  formatRemaining,
  nextSelection,
  secondsRemaining,
  type TestAttempt,
} from "@/lib/test-attempt";
import {
  getAttempt,
  saveAttemptAnswer,
  submitAttempt,
} from "@/services/test-attempt.service";
import { ModuleGate, usePermissions } from "./PermissionsProvider";
import {
  card,
  ErrorNote,
  errorText,
  primary,
  secondary,
  TestModal,
} from "./TestUI";
import { QuestionImage } from "./QuestionEditor";

function Player({ id }: { id: number }) {
  const access = usePermissions();
  const [attempt, setAttempt] = useState<TestAttempt | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [index, setIndex] = useState(0);
  const [anchor, setAnchor] = useState<{ seconds: number | null; at: number }>({
    seconds: null,
    at: 0,
  });
  const [now, setNow] = useState(() => Date.now());
  const [pending, setPending] = useState<{
    question: number;
    options: number[];
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [answerError, setAnswerError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [writer] = useState(() =>
    createAttemptWriter({ save: saveAttemptAnswer, submit: submitAttempt }),
  );
  const saveLock = useRef(false);
  const submitLock = useRef(false);
  const autoHandled = useRef<number | null>(null);
  const userId = access.account?.id;
  const canSave = access.can("test_attempt", "update");
  const canSubmit = access.can("test_attempt", "create");
  const finished = !!attempt && attemptFinished(attempt);
  const remaining = secondsRemaining(anchor.seconds, anchor.at, now);
  const expired = !finished && remaining === 0;

  const apply = useCallback(
    (value: TestAttempt) => {
      if (!userId || value.user.id !== userId)
        throw new Error("You can only open your own test attempts here.");
      const received = Date.now();
      setAttempt(value);
      setIndex((current) =>
        Math.min(current, Math.max(0, value.questions.length - 1)),
      );
      setPending(null);
      setAnswerError("");
      setAnchor({ seconds: value.remaining_seconds ?? null, at: received });
      setNow(received);
      if (
        !attemptFinished(value) &&
        value.remaining_seconds != null &&
        value.remaining_seconds > 0
      )
        autoHandled.current = null;
    },
    [userId],
  );

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const value = await getAttempt(id, controller.signal);
        if (!controller.signal.aborted) apply(value);
      } catch (error) {
        if (!controller.signal.aborted) setError(errorText(error));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [id, revision, apply]);

  useEffect(() => {
    if (finished || anchor.seconds == null || !attempt) return;
    const tick = () => setNow(Date.now());
    const interval = window.setInterval(tick, 1000);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [anchor.seconds, attempt, finished]);

  useEffect(() => {
    if (!pending && !saving && !submitting) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending, saving, submitting]);

  const finish = useCallback(
    async (automatic = false) => {
      if (
        submitLock.current ||
        !attempt ||
        attemptFinished(attempt) ||
        (!automatic && (pending || saveLock.current)) ||
        (!automatic && !canSubmit)
      )
        return;
      submitLock.current = true;
      setSubmitting(true);
      setSubmitError("");
      try {
        const value = canSubmit
          ? await writer.submit(id)
          : await getAttempt(id);
        apply(value);
        setConfirm(false);
        if (!attemptFinished(value))
          setSubmitError(
            "Your result is not ready yet. Refresh to check the server time.",
          );
      } catch (error) {
        setSubmitError(errorText(error));
      } finally {
        submitLock.current = false;
        setSubmitting(false);
      }
    },
    [attempt, pending, canSubmit, writer, id, apply],
  );

  useEffect(() => {
    if (loading || error || !expired || !attempt || autoHandled.current === id)
      return;
    autoHandled.current = id;
    void finish(true);
  }, [loading, error, expired, attempt, id, finish]);

  async function save(question: number, options: number[]) {
    if (
      !attempt ||
      finished ||
      expired ||
      saveLock.current ||
      submitLock.current ||
      !canSave
    )
      return;
    saveLock.current = true;
    setSaving(true);
    setAnswerError("");
    setPending({ question, options });
    try {
      const saved = await writer.save(id, question, options);
      const received = Date.now();
      setAttempt((current) =>
        current && !attemptFinished(current)
          ? {
              ...current,
              questions: current.questions.map((item) =>
                item.id === question
                  ? { ...item, selected_options: options }
                  : item,
              ),
            }
          : current,
      );
      setAnchor({ seconds: saved.remaining_seconds, at: received });
      setNow(received);
      setPending(null);
    } catch (error) {
      setAnswerError(`Answer not saved. ${errorText(error)}`);
      // A save may finalize an expired attempt. Read its authoritative result.
      try {
        const latest = await getAttempt(id);
        if (attemptFinished(latest)) apply(latest);
      } catch {
        /* Keep the local choice visible for retry. */
      }
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  if (loading)
    return (
      <p role="status" className="py-8">
        Loading test…
      </p>
    );
  if (error || !attempt)
    return (
      <div>
        <ErrorNote message={error || "Attempt not found."} />
        <button
          type="button"
          className={secondary}
          onClick={() => setRevision((value) => value + 1)}
        >
          Try again
        </button>
      </div>
    );
  const question =
    attempt.questions[
      Math.min(index, Math.max(0, attempt.questions.length - 1))
    ];
  const selected =
    pending?.question === question?.id
      ? pending.options
      : (question?.selected_options ?? []);
  const answered = attempt.questions.filter(
    (item) => item.selected_options.length > 0,
  ).length;
  const disabled =
    finished || expired || saving || submitting || !!pending || !canSave;
  const back = (
    <Link
      href="/student/test-series/attempts"
      className={secondary}
      onClick={(event) => {
        if (pending || saving || submitting) {
          event.preventDefault();
          setAnswerError("Save or discard your pending answer before leaving.");
        }
      }}
    >
      My attempts
    </Link>
  );
  return (
    <main>
      <header className={`${card} mb-5`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-orange">
              {finished ? "Test result" : "Test in progress"}
            </p>
            <h1 className="text-2xl font-bold text-brand-navy">
              {attempt.test_series.name}
            </h1>
            <p className="mt-2 text-sm text-gray-500">
              {answered} of {attempt.questions.length} answers saved
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {!finished && (
              <span
                aria-label="Time remaining"
                className={`rounded-xl px-4 py-2 font-mono font-semibold ${remaining != null && remaining < 60 ? "bg-red-50 text-red-700" : "bg-orange-50 text-brand-navy"}`}
              >
                {remaining == null
                  ? "No time limit"
                  : formatRemaining(remaining)}
              </span>
            )}
            {back}
          </div>
        </div>
        {finished ? (
          <>
            <p className="mt-4 text-sm text-gray-500">
              {attempt.status === "time_up"
                ? "Time completed. Your saved answers were scored."
                : "Your test has been submitted."}
            </p>
            <dl className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">
              {[
                [
                  "Score",
                  `${attempt.score ?? "—"} / ${attempt.total_marks ?? "—"}`,
                ],
                ["Correct", attempt.correct_count ?? "—"],
                ["Wrong", attempt.wrong_count ?? "—"],
                ["Skipped", attempt.skipped_count ?? "—"],
                [
                  "Rank",
                  attempt.rank == null
                    ? "—"
                    : `${attempt.rank} / ${attempt.total_ranked}`,
                ],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-gray-50 p-4">
                  <dt className="text-xs text-gray-500">{label}</dt>
                  <dd className="mt-2 text-lg font-semibold text-brand-navy">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
            <p role="status" className="text-sm text-gray-500">
              {submitting
                ? "Submitting your saved answers…"
                : saving
                  ? "Saving answer…"
                  : pending
                    ? "Your latest answer has not been saved."
                    : "Answers save automatically. Only saved answers are scored."}
            </p>
            {expired ? (
              <button
                type="button"
                disabled={submitting}
                className={primary}
                onClick={() => void finish(true)}
              >
                {submitting ? "Submitting…" : "Check result"}
              </button>
            ) : (
              <button
                type="button"
                className={primary}
                disabled={saving || submitting || !!pending || !canSubmit}
                onClick={() => {
                  setSubmitError("");
                  setConfirm(true);
                }}
              >
                Submit test
              </button>
            )}
          </div>
        )}
        {!finished && !canSave && (
          <p className="mt-3 text-sm text-amber-700">
            Answer saving is disabled for your account. Contact your
            administrator.
          </p>
        )}
        {!finished && !canSubmit && (
          <p className="mt-3 text-sm text-amber-700">
            Submission is disabled for your account. Contact your administrator.
          </p>
        )}
        <ErrorNote message={submitError} />
      </header>
      <ErrorNote message={answerError} />
      {pending && !saving && !submitting && !finished && (
        <div className="mb-5 flex flex-wrap gap-3">
          <button
            type="button"
            className={primary}
            disabled={expired || !canSave}
            onClick={() => void save(pending.question, pending.options)}
          >
            Retry saving
          </button>
          <button
            type="button"
            className={secondary}
            onClick={() => {
              setPending(null);
              setAnswerError("");
            }}
          >
            Discard unsaved choice
          </button>
        </div>
      )}
      <nav
        aria-label="Questions"
        className={`${card} mb-5 flex flex-wrap gap-2`}
      >
        {attempt.questions.map((item, position) => (
          <button
            key={item.id}
            type="button"
            aria-current={position === index ? "step" : undefined}
            aria-label={`Question ${position + 1}${item.selected_options.length ? ", answered" : ", unanswered"}`}
            className={`flex h-10 w-10 items-center justify-center rounded-lg border text-sm font-semibold ${position === index ? "border-brand-orange bg-brand-orange text-white" : item.selected_options.length ? "border-orange-200 bg-orange-50 text-orange-800" : "border-gray-200 text-gray-500"}`}
            onClick={() => setIndex(position)}
          >
            {position + 1}
          </button>
        ))}
      </nav>
      {question && (
        <section className={card} aria-label={`Question ${index + 1}`}>
          <div className="mb-4 flex flex-wrap justify-between gap-2">
            <h2 className="font-semibold text-brand-navy">
              Question {index + 1}
            </h2>
            <p className="text-xs text-gray-500">
              {question.marks} marks · −{question.negative_marks} incorrect ·{" "}
              {question.answer_type === "multiple"
                ? "Select all correct options"
                : "Select one option"}
            </p>
          </div>
          {question.text && (
            <p className="whitespace-pre-wrap break-words text-sm leading-7 text-gray-800">
              {question.text}
            </p>
          )}
          <QuestionImage url={question.image} alt="Question diagram" />
          <fieldset disabled={disabled} className="mt-5 space-y-3">
            <legend className="sr-only">Answer options</legend>
            {question.options.map((option, optionIndex) => (
              <label
                key={option.id}
                className={`flex items-start gap-3 rounded-xl border p-4 ${finished && option.is_correct ? "border-green-300 bg-green-50" : selected.includes(option.id) ? "border-orange-300 bg-orange-50" : "border-gray-200"} ${disabled ? "" : "cursor-pointer hover:border-orange-300"}`}
              >
                <input
                  type={
                    question.answer_type === "single" ? "radio" : "checkbox"
                  }
                  name={`question-${question.id}`}
                  checked={selected.includes(option.id)}
                  onChange={() => {
                    if (!disabled)
                      void save(
                        question.id,
                        nextSelection(question, selected, option.id),
                      );
                  }}
                  className="mt-1 h-4 w-4 shrink-0 accent-brand-orange"
                />
                <div className="min-w-0 flex-1">
                  <p className="whitespace-pre-wrap break-words text-sm leading-6">
                    {String.fromCharCode(65 + optionIndex)}. {option.text}
                  </p>
                  <QuestionImage
                    url={option.image}
                    alt={`Option ${String.fromCharCode(65 + optionIndex)} diagram`}
                  />
                  {finished && (
                    <p className="mt-2 text-xs font-semibold text-gray-600">
                      {option.is_correct ? "Correct answer" : ""}
                      {option.is_correct && selected.includes(option.id)
                        ? " · "
                        : ""}
                      {selected.includes(option.id) ? "Your selection" : ""}
                    </p>
                  )}
                </div>
              </label>
            ))}
          </fieldset>
          {!finished && (
            <button
              type="button"
              disabled={disabled || !selected.length}
              className={`${secondary} mt-4`}
              onClick={() => void save(question.id, [])}
            >
              Clear answer
            </button>
          )}
          {finished && (
            <div className="mt-5 rounded-xl bg-gray-50 p-4">
              <p className="text-sm font-semibold capitalize text-brand-navy">
                {question.result ?? "Result"} · {question.marks_awarded ?? "—"}{" "}
                marks
              </p>
              {question.explanation && (
                <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-gray-600">
                  {question.explanation}
                </p>
              )}
            </div>
          )}
          <div className="mt-6 flex justify-between gap-3">
            <button
              type="button"
              className={secondary}
              disabled={index === 0}
              onClick={() => setIndex((value) => value - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              className={secondary}
              disabled={index >= attempt.questions.length - 1}
              onClick={() => setIndex((value) => value + 1)}
            >
              Next
            </button>
          </div>
        </section>
      )}
      {confirm && !finished && (
        <TestModal
          title="Submit test?"
          busy={submitting}
          onClose={() => setConfirm(false)}
        >
          <p className="text-sm leading-7 text-gray-600">
            {answered} answered · {attempt.questions.length - answered}{" "}
            unanswered. Once submitted, this attempt is final and cannot be
            retaken.
          </p>
          <ErrorNote message={submitError} />
          <div className="mt-5 flex justify-end gap-3">
            <button
              type="button"
              disabled={submitting}
              className={secondary}
              onClick={() => setConfirm(false)}
            >
              Keep answering
            </button>
            <button
              type="button"
              disabled={submitting || saving || !!pending || !canSubmit}
              className={primary}
              onClick={() => void finish()}
            >
              {submitting ? "Submitting…" : "Submit test"}
            </button>
          </div>
        </TestModal>
      )}
    </main>
  );
}

export default function AttemptPlayer({ id }: { id: number }) {
  return (
    <ModuleGate module="test_attempt" action="read">
      <Player key={id} id={id} />
    </ModuleGate>
  );
}
