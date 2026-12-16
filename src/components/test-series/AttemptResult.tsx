"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import {
  FiArrowLeft,
  FiArrowRight,
  FiAward,
  FiBookOpen,
  FiCheck,
  FiMinus,
  FiTarget,
  FiX,
} from "react-icons/fi";
import { isReattempt, type TestAttempt } from "@/lib/test-attempt";
import { questionContent } from "@/lib/exam-session";
import { QuestionImage } from "./QuestionEditor";
import { secondary } from "./TestUI";
import LeaderboardButton from "./Leaderboard";
import AccountActions from "@/components/common/AccountActions";
import BackLink from "@/components/common/BackLink";
import styles from "./AttemptResult.module.css";
import ResultExtras from "./ResultExtras";
import { FeedbackButton } from "./TestFeedback";

const outcomes = {
  correct: {
    label: "Correct",
    color: "border-emerald-200 bg-emerald-50 text-emerald-700",
    Icon: FiCheck,
  },
  wrong: {
    label: "Wrong",
    color: "border-red-200 bg-red-50 text-red-700",
    Icon: FiX,
  },
  skipped: {
    label: "Skipped",
    color: "border-slate-200 bg-slate-50 text-slate-500",
    Icon: FiMinus,
  },
};

export default function AttemptResult({
  attempt,
  index,
  onGo,
  celebrate = false,
  catalogHref = "/student/test-series",
  attemptsHref = "/student/test-series/attempts",
}: {
  attempt: TestAttempt;
  index: number;
  onGo: (index: number) => void;
  celebrate?: boolean;
  catalogHref?: string;
  attemptsHref?: string;
}) {
  const [celebrationEnded, setCelebrationEnded] = useState(false);
  const question = attempt.questions[index];
  const correct = attempt.correct_count;
  const wrong = attempt.wrong_count;
  const answered = correct != null && wrong != null ? correct + wrong : null;
  const accuracy =
    answered && correct != null ? Math.round((correct / answered) * 100) : null;
  const score = attempt.score == null ? null : Number(attempt.score);
  const total =
    attempt.total_marks == null ? null : Number(attempt.total_marks);
  const scorePercent =
    score != null &&
    Number.isFinite(score) &&
    total != null &&
    Number.isFinite(total) &&
    total > 0
      ? Math.max(0, Math.min(100, (score / total) * 100))
      : 0;
  const outcome = question?.result ? outcomes[question.result] : null;

  return (
    <main className="min-h-dvh bg-[#F5F7FB] text-gray-900">
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <BackLink href={catalogHref}>Back to test series</BackLink>
          <AccountActions />
        </div>
        <header
          className={`${styles.enter} relative overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm`}
        >
          {celebrate && !celebrationEnded && (
            <div
              aria-hidden="true"
              className={styles.celebration}
              onAnimationEnd={(event) => {
                if (event.target === event.currentTarget)
                  setCelebrationEnded(true);
              }}
            >
              {Array.from({ length: 36 }, (_, piece) => (
                <i
                  key={piece}
                  className={styles.confetti}
                  style={
                    {
                      "--x": `${(piece * 37 + 7) % 100}%`,
                      "--drift": `${(piece % 2 ? 1 : -1) * (30 + (piece % 7) * 14)}px`,
                      "--delay": `${(piece % 9) * 0.045}s`,
                      "--spin": `${(piece % 2 ? 1 : -1) * (180 + piece * 17)}deg`,
                      backgroundColor: [
                        "#E8621A",
                        "#F5BC53",
                        "#15213D",
                        "#8FA6CF",
                        "#68BBA5",
                      ][piece % 5],
                      borderRadius: piece % 3 === 0 ? "50%" : "2px",
                    } as CSSProperties
                  }
                />
              ))}
            </div>
          )}
          <div className="grid lg:grid-cols-[1fr_340px]">
            <div className="p-6 sm:p-8 lg:p-9">
              <div className="mb-5 flex items-center gap-3">
                <span
                  className={`${celebrate ? styles.medal : ""} flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-orange-100 bg-orange-50 text-brand-orange`}
                >
                  <FiAward aria-hidden="true" className="h-7 w-7" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-brand-orange">
                    Test result
                  </p>
                  <p className="mt-1 text-sm font-medium text-gray-500">
                    Submission confirmed
                  </p>
                </div>
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-brand-navy sm:text-4xl">
                Test completed!
              </h1>
              <p className="mt-3 text-base font-semibold text-brand-navy sm:text-lg">
                {attempt.test_series.name}
              </p>
              <p
                role="status"
                className="mt-2 max-w-xl text-sm leading-6 text-gray-500"
              >
                {attempt.status === "time_up"
                  ? "Time completed. Your saved answers were scored."
                  : "Your test has been submitted."}{" "}
                Review your answers and explanations below.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <a
                  href="#answer-review"
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-orange px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
                >
                  <FiBookOpen aria-hidden="true" />
                  Review answers
                </a>
                <LeaderboardButton series={attempt.test_series} />
                <Link className={secondary} href={attemptsHref}>
                  My attempts
                </Link>
              </div>
            </div>
            <div className="border-t border-gray-100 bg-orange-50/40 p-5 sm:p-7 lg:border-l lg:border-t-0">
              <div className="flex h-full flex-col justify-center rounded-2xl bg-brand-navy p-6 text-white sm:p-7">
                <p className="text-xs font-semibold uppercase tracking-widest text-slate-300">
                  Your score
                </p>
                <p className="mt-4 flex flex-wrap items-baseline gap-x-2 tabular-nums">
                  <span className="text-5xl font-bold tracking-tight">
                    {attempt.score ?? "—"}
                  </span>
                  <span className="text-lg text-slate-300">
                    / {attempt.total_marks ?? "—"}
                  </span>
                </p>
                <p className="mt-2 text-xs text-slate-300">Marks scored</p>
                <div
                  aria-hidden="true"
                  className="my-5 h-1.5 overflow-hidden rounded-full bg-white/15"
                >
                  <div
                    className={`${styles.scoreBar} h-full origin-left rounded-full bg-orange-400`}
                    style={{ width: `${scorePercent}%` }}
                  />
                </div>
                <dl className="flex items-center justify-between gap-3 border-t border-white/15 pt-4">
                  <dt className="flex items-center gap-2 text-sm text-slate-300">
                    <FiAward aria-hidden="true" />
                    Rank
                  </dt>
                  <dd className="text-lg font-semibold tabular-nums">
                    {isReattempt(attempt)
                      ? "Not ranked"
                      : attempt.rank == null
                        ? "—"
                        : `${attempt.rank} / ${attempt.total_ranked}`}
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </header>
        {isReattempt(attempt) && (
          <p className="mt-4 rounded-xl border border-orange-100 bg-orange-50 px-4 py-3 text-sm text-brand-navy">
            Practice re-attempt
            {attempt.attempt_number
              ? ` · Attempt ${attempt.attempt_number}`
              : ""}
            . This score does not change your first-attempt leaderboard rank.
          </p>
        )}
        <section
          aria-label="Performance summary"
          className={`${styles.enter} my-5 grid grid-cols-2 gap-3 lg:grid-cols-4`}
        >
          {[
            {
              label: "Accuracy",
              value: accuracy == null ? "—" : `${accuracy}%`,
              detail: "Correct / answered",
              Icon: FiTarget,
              color: "bg-orange-50 text-brand-orange",
            },
            {
              label: "Correct",
              value: correct ?? "—",
              detail: "Correct answers",
              Icon: FiCheck,
              color: "bg-emerald-50 text-emerald-700",
            },
            {
              label: "Wrong",
              value: wrong ?? "—",
              detail: "Incorrect answers",
              Icon: FiX,
              color: "bg-red-50 text-red-600",
            },
            {
              label: "Skipped",
              value: attempt.skipped_count ?? "—",
              detail: "Unanswered questions",
              Icon: FiMinus,
              color: "bg-slate-100 text-slate-600",
            },
          ].map(({ label, value, detail, Icon, color }) => (
            <div
              key={label}
              className="flex items-start gap-3 rounded-2xl border border-gray-200 bg-white p-4 sm:p-5"
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${color}`}
              >
                <Icon aria-hidden="true" className="h-4.5 w-4.5" />
              </span>
              <dl>
                <dt className="text-xs font-medium text-gray-500">{label}</dt>
                <dd className="mt-1 text-2xl font-bold tabular-nums text-brand-navy">
                  {value}
                </dd>
                <dd className="mt-1 hidden text-xs text-gray-500 sm:block">
                  {detail}
                </dd>
              </dl>
            </div>
          ))}
        </section>
        <ResultExtras attempt={attempt} />
        <section
          id="answer-review"
          aria-labelledby="answer-review-title"
          className="scroll-mt-6 pt-3"
        >
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2
                id="answer-review-title"
                className="text-xl font-bold text-brand-navy"
              >
                Answer review
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                Explore your responses and the correct answers.
              </p>
            </div>
            <span className="text-xs text-gray-500">
              {attempt.questions.length}{" "}
              {attempt.questions.length === 1 ? "question" : "questions"}
            </span>
          </div>
          <div className="grid items-start gap-5 lg:grid-cols-[260px_1fr]">
            <nav
              aria-label="Result questions"
              className="rounded-2xl border border-gray-200 bg-white p-5 lg:sticky lg:top-6"
            >
              <h3 className="text-sm font-semibold text-brand-navy">
                Question overview
              </h3>
              <p className="mt-1 text-xs text-gray-500">
                Select a question to review
              </p>
              <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(36px,1fr))] gap-2">
                {attempt.questions.map((item, position) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={`Question ${position + 1}, ${item.result ?? "result"}`}
                    aria-current={position === index ? "step" : undefined}
                    onClick={() => onGo(position)}
                    className={`h-9 rounded-lg border text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange ${item.result ? (outcomes[item.result]?.color ?? outcomes.skipped.color) : outcomes.skipped.color} ${position === index ? "ring-2 ring-brand-navy ring-offset-2" : "hover:border-brand-navy"}`}
                  >
                    {position + 1}
                  </button>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap gap-x-3 gap-y-2 border-t border-gray-100 pt-4 text-[11px] text-gray-500">
                {Object.entries(outcomes).map(([key, value]) => (
                  <span key={key} className="inline-flex items-center gap-1.5">
                    <span
                      className={`h-2.5 w-2.5 rounded-sm border ${value.color}`}
                    />
                    {value.label}
                  </span>
                ))}
              </div>
            </nav>
            {question ? (
              <article
                aria-label={`Question ${index + 1}`}
                className="overflow-hidden rounded-2xl border border-gray-200 bg-white"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4 sm:px-6">
                  <div>
                    <p className="text-xs font-medium text-brand-orange">
                      {questionContent(question.text).section}
                    </p>
                    <h3 className="mt-1 font-semibold text-brand-navy">
                      Question {index + 1}{" "}
                      <span className="text-sm font-normal text-gray-400">
                        of {attempt.questions.length}
                      </span>
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <FeedbackButton
                      test={attempt.test_series}
                      attemptId={attempt.id}
                      questionId={question.id}
                      questions={attempt.questions}
                    />
                    {outcome && (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${outcome.color}`}
                      >
                        <outcome.Icon aria-hidden="true" />
                        {outcome.label}
                      </span>
                    )}
                    <span className="text-xs font-semibold text-gray-600">
                      {question.marks_awarded ?? "—"} marks
                    </span>
                  </div>
                </div>
                <div className="p-5 sm:p-6">
                  <p className="whitespace-pre-wrap break-words text-base leading-7 text-brand-navy">
                    {questionContent(question.text).text}
                  </p>
                  <QuestionImage url={question.image} alt="Question diagram" />
                  <ol className="mt-6 space-y-3">
                    {question.options.map((option, position) => {
                      const selected = question.selected_options.includes(
                        option.id,
                      );
                      return (
                        <li
                          key={option.id}
                          className={`rounded-xl border p-4 ${option.is_correct ? "border-emerald-200 bg-emerald-50/70" : selected ? "border-red-200 bg-red-50/70" : "border-gray-200 bg-white"}`}
                        >
                          <div className="flex items-start gap-3">
                            <span
                              aria-hidden="true"
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-semibold ${option.is_correct ? "border-emerald-200 bg-emerald-100 text-emerald-800" : selected ? "border-red-200 bg-red-100 text-red-700" : "border-gray-200 bg-gray-50 text-gray-500"}`}
                            >
                              {String.fromCharCode(65 + position)}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="whitespace-pre-wrap break-words text-sm leading-7">
                                {option.text}
                              </p>
                              <QuestionImage
                                url={option.image}
                                alt={`Option ${String.fromCharCode(65 + position)} diagram`}
                              />
                              {(option.is_correct || selected) && (
                                <p
                                  className={`mt-2 flex flex-wrap items-center gap-1.5 text-xs font-semibold ${option.is_correct ? "text-emerald-700" : "text-red-600"}`}
                                >
                                  {option.is_correct ? (
                                    <FiCheck aria-hidden="true" />
                                  ) : (
                                    <FiX aria-hidden="true" />
                                  )}
                                  {option.is_correct ? "Correct answer" : ""}
                                  {option.is_correct && selected ? " · " : ""}
                                  {selected ? "Your selection" : ""}
                                </p>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                  {question.explanation && (
                    <div className="mt-6 rounded-xl border border-orange-100 bg-orange-50/50 p-4 sm:p-5">
                      <h4 className="flex items-center gap-2 text-sm font-semibold text-brand-navy">
                        <FiBookOpen
                          aria-hidden="true"
                          className="text-brand-orange"
                        />
                        Explanation
                      </h4>
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-gray-600">
                        {question.explanation}
                      </p>
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-gray-100 bg-gray-50/50 px-5 py-4 sm:px-6">
                  <button
                    type="button"
                    className={secondary}
                    disabled={index === 0}
                    onClick={() => onGo(index - 1)}
                  >
                    <FiArrowLeft aria-hidden="true" />
                    Previous
                  </button>
                  <span className="hidden text-xs tabular-nums text-gray-500 sm:inline">
                    {index + 1} / {attempt.questions.length}
                  </span>
                  <button
                    type="button"
                    className={secondary}
                    disabled={index >= attempt.questions.length - 1}
                    onClick={() => onGo(index + 1)}
                  >
                    Next
                    <FiArrowRight aria-hidden="true" />
                  </button>
                </div>
              </article>
            ) : (
              <p className="rounded-2xl border border-gray-200 bg-white p-6 text-sm text-gray-500">
                No question review is available for this result.
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
