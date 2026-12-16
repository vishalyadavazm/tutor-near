"use client";

import Link from "next/link";
import {
  formatRemaining,
  isReattempt,
  type TestAttempt,
} from "@/lib/test-attempt";
import {
  examCounts,
  examSections,
  examStatusLabels,
  questionContent,
  questionStatus,
  type ExamNavigation,
  type ExamStatus,
} from "@/lib/exam-session";
import { QuestionImage } from "./QuestionEditor";
import { ErrorNote, TestModal } from "./TestUI";
import AccountActions from "@/components/common/AccountActions";
import { FeedbackButton } from "./TestFeedback";

const button =
  "inline-flex min-h-10 items-center justify-center border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45";
const neutral = `${button} border-gray-300 bg-white text-gray-700 hover:bg-gray-50`;
const action = `${button} border-brand-navy bg-brand-navy text-white hover:bg-[#243759]`;
const badgeStyles: Record<ExamStatus, string> = {
  answered:
    "rounded-t-xl rounded-b-sm border-green-700 bg-green-600 text-white",
  not_answered:
    "rounded-t-sm rounded-b-xl border-red-600 bg-red-500 text-white",
  not_visited: "rounded-sm border-gray-300 bg-gray-100 text-gray-700",
  review: "rounded-full border-purple-700 bg-purple-600 text-white",
  answered_review: "rounded-full border-purple-700 bg-purple-600 text-white",
};
function StatusBadge({
  status,
  children,
}: {
  status: ExamStatus;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`relative inline-flex h-8 w-9 shrink-0 items-center justify-center border text-xs font-semibold ${badgeStyles[status]}`}
    >
      {children}
      {status === "answered_review" && (
        <span
          aria-hidden="true"
          className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-green-600 text-[10px]"
        >
          ✓
        </span>
      )}
    </span>
  );
}

export interface ExamWorkspaceProps {
  attemptsHref: string;
  attempt: TestAttempt;
  index: number;
  navigation: ExamNavigation;
  remaining: number | null;
  selected: number[];
  saving: boolean;
  submitting: boolean;
  pending: boolean;
  canSave: boolean;
  canSubmit: boolean;
  answerError: string;
  submitError: string;
  uiError: string;
  confirm: boolean;
  dialog: "instructions" | "paper" | "palette" | null;
  fontSize: number;
  fullscreen: boolean;
  onGo: (index: number) => void;
  onSelect: (option: number) => void;
  onSaveNext: () => void;
  onReviewNext: () => void;
  onClear: () => void;
  onSubmit: () => void;
  onConfirm: (value: boolean) => void;
  onRetry: () => void;
  onDiscard: () => void;
  onDialog: (dialog: ExamWorkspaceProps["dialog"]) => void;
  onFont: (change: number) => void;
  onFullscreen: () => void;
  onExit: (event: React.MouseEvent<HTMLAnchorElement>) => void;
}

export default function ExamWorkspace(props: ExamWorkspaceProps) {
  const {
    attempt,
    index,
    navigation,
    remaining,
    selected,
    saving,
    submitting,
    pending,
    canSave,
    canSubmit,
  } = props;
  const question = attempt.questions[index];
  const sections = examSections(attempt.questions);
  const currentSection = sections.find((section) =>
    section.indices.includes(index),
  );
  const counts = examCounts(attempt.questions, navigation);
  const answered = counts.answered + counts.answered_review;
  const expired = remaining === 0;
  const busy = saving || submitting || pending;
  const disabled = expired || busy || !canSave;
  const displayName =
    attempt.user_name?.trim() || attempt.user.name?.trim() || "Candidate";
  const candidate = displayName.includes("@")
    ? displayName.split("@")[0]
    : displayName;
  const statuses: ExamStatus[] = [
    "answered",
    "not_answered",
    "not_visited",
    "review",
    "answered_review",
  ];
  const palette = () => (
    <>
      <div className="border-b border-gray-200 bg-white px-5 py-4">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-gray-300 bg-gray-100 font-semibold text-gray-600"
          >
            {candidate.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="text-xs text-gray-500">Candidate</p>
            <p className="truncate text-sm font-semibold text-gray-900">
              {candidate}
            </p>
          </div>
        </div>
      </div>
      <div
        aria-label="Answer status legend"
        className="grid grid-cols-2 gap-x-3 gap-y-3 border-b border-gray-200 bg-white px-4 py-4"
      >
        {statuses.map((status) => (
          <div
            key={status}
            className={`flex items-center gap-2 ${status === "answered_review" ? "col-span-2" : ""}`}
          >
            <StatusBadge status={status}>{counts[status]}</StatusBadge>
            <span className="text-[11px] leading-4 text-gray-600">
              {examStatusLabels[status]}
            </span>
          </div>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto bg-[#f1f5f9] p-4">
        <h2 className="text-sm font-semibold text-gray-800">
          Question palette
        </h2>
        <p className="mb-4 mt-1 text-xs text-gray-500">
          {currentSection?.name ?? "Questions"}
        </p>
        <nav aria-label="Questions" className="grid grid-cols-5 gap-3">
          {(currentSection?.indices ?? []).map((position) => {
            const item = attempt.questions[position];
            const status = questionStatus(item, navigation);
            return (
              <button
                type="button"
                key={item.id}
                disabled={busy}
                aria-current={position === index ? "step" : undefined}
                aria-label={`Question ${position + 1}, ${examStatusLabels[status]}`}
                title={`Question ${position + 1}: ${examStatusLabels[status]}`}
                onClick={() => {
                  props.onGo(position);
                  props.onDialog(null);
                }}
                className={`relative h-10 w-11 border text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-45 ${badgeStyles[status]} ${position === index ? "ring-2 ring-brand-navy ring-offset-2" : ""}`}
              >
                {position + 1}
                {status === "answered_review" && (
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-green-600 text-[10px]"
                  >
                    ✓
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
      <div className="space-y-3 border-t border-gray-200 bg-white p-4">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className={`${neutral} text-xs`}
            onClick={() => props.onDialog("paper")}
          >
            Question Paper
          </button>
          <button
            type="button"
            className={`${neutral} text-xs`}
            onClick={() => props.onDialog("instructions")}
          >
            Instructions
          </button>
        </div>
        <button
          type="button"
          className={`${action} w-full`}
          disabled={
            submitting || (!expired && (saving || pending || !canSubmit))
          }
          onClick={() => (expired ? props.onSubmit() : props.onConfirm(true))}
        >
          {submitting
            ? "Submitting…"
            : expired
              ? "Check result"
              : "Submit test"}
        </button>
      </div>
    </>
  );

  return (
    <main
      aria-label="Online examination workspace"
      className="flex min-h-dvh flex-col bg-white text-gray-900 lg:h-dvh lg:min-h-0"
    >
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 bg-brand-navy px-4 py-3 text-white sm:px-6">
        <div className="min-w-0 flex-1">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-widest text-blue-200">
            TutorNear · Online test
          </p>
          <h1 className="text-sm font-semibold sm:text-base">
            {attempt.test_series.name}
          </h1>
          {attempt.attempt_number != null && (
            <p className="mt-1 text-xs text-blue-100">
              Attempt {attempt.attempt_number}
              {isReattempt(attempt)
                ? " · Practice re-attempt · Not ranked"
                : " · First attempt"}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <AccountActions disabled={busy} />
          <div className="border border-white/20 bg-white/5 px-3 py-1.5 text-center">
            <p className="text-[10px] uppercase tracking-wide text-blue-100">
              Time left
            </p>
            <p
              role="timer"
              aria-label="Time remaining"
              className={`font-mono text-xl font-bold tabular-nums ${remaining != null && remaining < 60 ? "text-red-300" : "text-white"}`}
            >
              {remaining == null ? "No time limit" : formatRemaining(remaining)}
            </p>
          </div>
          <button
            type="button"
            onClick={props.onFullscreen}
            className="hidden border border-white/30 px-3 py-2 text-xs hover:bg-white/10 sm:inline-flex"
          >
            {props.fullscreen ? "Exit fullscreen" : "Full screen"}
          </button>
        </div>
      </header>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-gray-200 bg-[#f8fafc] px-4 py-2 text-xs sm:px-6">
        <span>
          {attempt.questions.length} questions <span aria-hidden="true">·</span>{" "}
          {answered} saved
        </span>
        <div className="flex items-center gap-2">
          <span className="hidden text-gray-500 sm:inline">Text size</span>
          <button
            type="button"
            aria-label="Decrease question text size"
            disabled={props.fontSize <= 15}
            onClick={() => props.onFont(-2)}
            className="border border-gray-300 bg-white px-2 py-1 disabled:opacity-40"
          >
            A−
          </button>
          <button
            type="button"
            aria-label="Increase question text size"
            disabled={props.fontSize >= 23}
            onClick={() => props.onFont(2)}
            className="border border-gray-300 bg-white px-2 py-1 disabled:opacity-40"
          >
            A+
          </button>
          <button
            type="button"
            aria-expanded={props.dialog === "palette"}
            className="ml-2 border border-gray-300 bg-white px-2 py-1 lg:hidden"
            onClick={() => props.onDialog("palette")}
          >
            Questions
          </button>
          <Link
            href={props.attemptsHref}
            onClick={props.onExit}
            className="ml-2 text-gray-600 underline underline-offset-2"
          >
            Exit test
          </Link>
          {question && (
            <FeedbackButton
              test={attempt.test_series}
              attemptId={attempt.id}
              questionId={question.id}
              questions={attempt.questions}
              timerRunning
            />
          )}
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <nav
            aria-label="Test sections"
            className="flex shrink-0 gap-1 overflow-x-auto border-b border-gray-200 bg-white px-4 py-2"
          >
            {sections.map((section) => (
              <button
                type="button"
                key={section.name}
                aria-current={
                  currentSection?.name === section.name ? "true" : undefined
                }
                disabled={busy}
                onClick={() => props.onGo(section.indices[0])}
                className={`whitespace-nowrap border px-3 py-2 text-xs font-medium disabled:opacity-45 ${currentSection?.name === section.name ? "border-brand-navy bg-brand-navy text-white" : "border-gray-300 text-gray-700 hover:bg-gray-50"}`}
              >
                {section.name}
              </button>
            ))}
          </nav>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-5 py-3">
            <h2 className="text-sm font-semibold">Question No. {index + 1}</h2>
            {question && (
              <p className="text-xs text-gray-600">
                Marks{" "}
                <span className="font-semibold text-green-700">
                  +{question.marks}
                </span>
                <span className="mx-3 text-gray-300">|</span>Negative{" "}
                <span className="font-semibold text-red-600">
                  −{question.negative_marks}
                </span>
              </p>
            )}
          </div>
          <div
            key={question?.id}
            className="min-h-64 flex-1 overflow-y-auto px-5 py-6 sm:px-7"
          >
            <ErrorNote
              message={props.uiError || props.submitError || props.answerError}
            />
            {pending && !saving && !submitting && (
              <div className="mb-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={action}
                  disabled={expired || !canSave}
                  onClick={props.onRetry}
                >
                  Retry saving
                </button>
                <button
                  type="button"
                  className={neutral}
                  onClick={props.onDiscard}
                >
                  Discard unsaved choice
                </button>
              </div>
            )}
            {!canSave && (
              <p className="mb-4 text-sm text-amber-700">
                Answer saving is disabled for your account. Contact your
                administrator.
              </p>
            )}
            {!canSubmit && (
              <p className="mb-4 text-sm text-amber-700">
                Submission is disabled for your account. Contact your
                administrator.
              </p>
            )}
            {question && (
              <section
                aria-label={`Question ${index + 1}`}
                style={{ fontSize: `${props.fontSize}px` }}
              >
                <p className="mb-5 text-xs text-gray-500">
                  {question.answer_type === "multiple"
                    ? "Select all correct options."
                    : "Choose one correct option."}
                </p>
                {question.text && (
                  <p className="whitespace-pre-wrap break-words leading-8">
                    {questionContent(question.text).text}
                  </p>
                )}
                <QuestionImage url={question.image} alt="Question diagram" />
                <fieldset disabled={disabled} className="mt-7 space-y-3">
                  <legend className="sr-only">Answer options</legend>
                  {question.options.map((option, optionIndex) => (
                    <label
                      key={option.id}
                      className={`flex items-start gap-3 border px-4 py-3 ${selected.includes(option.id) ? "border-blue-300 bg-blue-50/60" : "border-transparent hover:border-gray-200 hover:bg-gray-50"} ${disabled ? "" : "cursor-pointer"}`}
                    >
                      <input
                        type={
                          question.answer_type === "single"
                            ? "radio"
                            : "checkbox"
                        }
                        name={`question-${question.id}`}
                        checked={selected.includes(option.id)}
                        onChange={() => props.onSelect(option.id)}
                        className="mt-1.5 h-4 w-4 shrink-0 accent-blue-700"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="whitespace-pre-wrap break-words leading-7">
                          <span className="mr-3 text-gray-500">
                            ({String.fromCharCode(65 + optionIndex)})
                          </span>
                          {option.text}
                        </span>
                        <QuestionImage
                          url={option.image}
                          alt={`Option ${String.fromCharCode(65 + optionIndex)} diagram`}
                        />
                      </span>
                    </label>
                  ))}
                </fieldset>
              </section>
            )}
          </div>
          <div
            role="status"
            className="shrink-0 border-t border-gray-100 px-5 py-2 text-xs text-gray-500"
          >
            {submitting
              ? "Submitting saved answers…"
              : saving
                ? "Saving response…"
                : pending
                  ? "Response not saved. Retry or discard your change."
                  : expired
                    ? "Time completed. Your saved answers are being submitted."
                    : "Responses save automatically. Use Save & Next to continue."}
          </div>
          <footer className="sticky bottom-0 flex shrink-0 flex-wrap items-center gap-2 border-t border-gray-300 bg-[#f8fafc] px-4 py-3 lg:static">
            <button
              type="button"
              disabled={disabled}
              className={`${button} border-purple-300 bg-white text-purple-800 hover:bg-purple-50`}
              onClick={props.onReviewNext}
            >
              Mark for Review & Next
            </button>
            <button
              type="button"
              disabled={disabled || !selected.length}
              className={neutral}
              onClick={props.onClear}
            >
              Clear Response
            </button>
            <button
              type="button"
              disabled={busy || index === 0}
              className={`${neutral} sm:ml-auto`}
              onClick={() => props.onGo(index - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              disabled={disabled}
              className={action}
              onClick={props.onSaveNext}
            >
              Save & Next
            </button>
            <button
              type="button"
              disabled={submitting || (!expired && (busy || !canSubmit))}
              className={`${action} w-full lg:hidden`}
              onClick={() =>
                expired ? props.onSubmit() : props.onConfirm(true)
              }
            >
              {submitting
                ? "Submitting…"
                : expired
                  ? "Check result"
                  : "Submit test"}
            </button>
          </footer>
        </div>
        <aside
          aria-label="Candidate and question navigation"
          className="hidden w-[300px] shrink-0 flex-col border-l border-gray-300 lg:flex"
        >
          {palette()}
        </aside>
      </div>
      {props.dialog === "palette" && (
        <TestModal
          title="Question palette"
          onClose={() => props.onDialog(null)}
        >
          <div className="mb-3 flex flex-wrap gap-2">
            {sections.map((section) => (
              <button
                key={section.name}
                type="button"
                disabled={busy}
                className={neutral}
                onClick={() => props.onGo(section.indices[0])}
              >
                {section.name}
              </button>
            ))}
          </div>
          <div className="flex max-h-[65dvh] flex-col">{palette()}</div>
        </TestModal>
      )}
      {props.dialog === "instructions" && (
        <TestModal
          title="Test instructions"
          onClose={() => props.onDialog(null)}
        >
          <ol className="list-decimal space-y-4 pl-5 text-sm leading-7 text-gray-700">
            <li>
              The timer shows the time remaining for the whole test. When time
              ends, your saved answers are submitted automatically.
            </li>
            <li>
              Choose an option to save your response. For questions with
              multiple answers, select every option you consider correct.
            </li>
            <li>
              <strong>Save & Next</strong> confirms your saved response and
              moves on. <strong>Clear Response</strong> removes the saved
              answer.
            </li>
            <li>
              <strong>Mark for Review & Next</strong> flags a question to
              revisit. A saved answer still counts when the question is marked.
            </li>
            <li>
              Use the section buttons or question palette to move around. Review
              flags are kept on this device; saved answers stay with your test.
            </li>
            <li>
              Read each question’s marks and penalty. Check your summary before
              submitting; a completed attempt is final.
            </li>
          </ol>
          <div className="mt-6 flex justify-end">
            <button
              type="button"
              className={action}
              onClick={() => props.onDialog(null)}
            >
              Continue test
            </button>
          </div>
        </TestModal>
      )}
      {props.dialog === "paper" && (
        <TestModal title="Question Paper" onClose={() => props.onDialog(null)}>
          <div className="space-y-6">
            {attempt.questions.map((item, position) => (
              <article key={item.id} className="border-b border-gray-200 pb-5">
                <p className="mb-2 text-xs text-gray-500">
                  {questionContent(item.text).section}
                </p>
                <h3 className="font-semibold">Question {position + 1}</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-7">
                  {questionContent(item.text).text}
                </p>
                <QuestionImage
                  url={item.image}
                  alt={`Question ${position + 1} diagram`}
                />
                <ol className="my-3 list-[upper-alpha] space-y-2 pl-6 text-sm">
                  {item.options.map((option) => (
                    <li key={option.id}>
                      {option.text}
                      <QuestionImage url={option.image} alt="Option diagram" />
                    </li>
                  ))}
                </ol>
                <button
                  type="button"
                  disabled={busy}
                  className={neutral}
                  onClick={() => {
                    props.onGo(position);
                    props.onDialog(null);
                  }}
                >
                  Go to question {position + 1}
                </button>
              </article>
            ))}
          </div>
        </TestModal>
      )}
      {props.confirm && (
        <TestModal
          title="Submit test?"
          busy={submitting}
          onClose={() => props.onConfirm(false)}
        >
          <p className="text-sm leading-7 text-gray-600">
            {answered} answered · {attempt.questions.length - answered}{" "}
            unanswered. Saved answers marked for review are included in your
            score. You cannot change answers after submission.
          </p>
          <div className="my-5 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border border-gray-200 p-3">Section</th>
                  <th className="border border-gray-200 p-3">Answered</th>
                  <th className="border border-gray-200 p-3">Unanswered</th>
                  <th className="border border-gray-200 p-3">Marked</th>
                </tr>
              </thead>
              <tbody>
                {sections.map((section) => {
                  const items = section.indices.map(
                    (position) => attempt.questions[position],
                  );
                  const saved = items.filter(
                    (item) => item.selected_options.length,
                  ).length;
                  return (
                    <tr key={section.name}>
                      <th className="border border-gray-200 p-3 font-medium">
                        {section.name}
                      </th>
                      <td className="border border-gray-200 p-3">{saved}</td>
                      <td className="border border-gray-200 p-3">
                        {items.length - saved}
                      </td>
                      <td className="border border-gray-200 p-3">
                        {
                          items.filter((item) =>
                            navigation.reviewed.includes(item.id),
                          ).length
                        }
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ErrorNote message={props.submitError} />
          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              disabled={submitting}
              className={neutral}
              onClick={() => props.onConfirm(false)}
            >
              Return to test
            </button>
            <button
              type="button"
              disabled={busy || !canSubmit}
              className={action}
              onClick={props.onSubmit}
            >
              {submitting ? "Submitting…" : "Submit test"}
            </button>
          </div>
        </TestModal>
      )}
    </main>
  );
}
