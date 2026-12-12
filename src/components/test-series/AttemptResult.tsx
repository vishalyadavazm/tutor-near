"use client";

import Link from "next/link";
import type { TestAttempt } from "@/lib/test-attempt";
import { questionContent } from "@/lib/exam-session";
import { QuestionImage } from "./QuestionEditor";
import { card, secondary } from "./TestUI";
import LeaderboardButton from "./Leaderboard";
import AccountActions from "@/components/common/AccountActions";
import BackLink from "@/components/common/BackLink";

export default function AttemptResult({
  attempt,
  index,
  onGo,
}: {
  attempt: TestAttempt;
  index: number;
  onGo: (index: number) => void;
}) {
  const question = attempt.questions[index];
  return (
    <main className="mx-auto min-h-dvh max-w-7xl px-4 py-6 text-gray-900 sm:px-6">
      <BackLink href="/student/test-series" className="mb-4">
        Back to test series
      </BackLink>
      <header className={`${card} mb-5`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-orange">
              Test result
            </p>
            <h1 className="text-2xl font-bold text-brand-navy">
              {attempt.test_series.name}
            </h1>
            <p className="mt-3 text-sm text-gray-500">
              {attempt.status === "time_up"
                ? "Time completed. Your saved answers were scored."
                : "Your test has been submitted."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <AccountActions />
            <LeaderboardButton series={attempt.test_series} />
            <Link className={secondary} href="/student/test-series/attempts">
              My attempts
            </Link>
          </div>
        </div>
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
            <div key={label} className="rounded-lg bg-gray-50 p-4">
              <dt className="text-xs text-gray-500">{label}</dt>
              <dd className="mt-2 text-lg font-semibold text-brand-navy">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </header>
      <nav
        aria-label="Result questions"
        className={`${card} mb-5 flex flex-wrap gap-2`}
      >
        {attempt.questions.map((item, position) => (
          <button
            key={item.id}
            type="button"
            aria-label={`Question ${position + 1}, ${item.result ?? "result"}`}
            aria-current={position === index ? "step" : undefined}
            onClick={() => onGo(position)}
            className={`h-10 w-10 rounded border text-sm font-semibold ${item.result === "correct" ? "border-green-300 bg-green-50 text-green-800" : item.result === "wrong" ? "border-red-300 bg-red-50 text-red-800" : "border-gray-200 bg-gray-50 text-gray-600"} ${position === index ? "ring-2 ring-brand-navy ring-offset-2" : ""}`}
          >
            {position + 1}
          </button>
        ))}
      </nav>
      {question && (
        <section aria-label={`Question ${index + 1}`} className={card}>
          <div className="mb-4 flex flex-wrap justify-between gap-3">
            <div>
              <p className="mb-1 text-xs text-gray-500">
                {questionContent(question.text).section}
              </p>
              <h2 className="font-semibold text-brand-navy">
                Question {index + 1}
              </h2>
            </div>
            <p className="text-sm font-semibold capitalize">
              {question.result ?? "Result"} · {question.marks_awarded ?? "—"}{" "}
              marks
            </p>
          </div>
          <p className="whitespace-pre-wrap text-sm leading-7">
            {questionContent(question.text).text}
          </p>
          <QuestionImage url={question.image} alt="Question diagram" />
          <ol className="mt-5 space-y-3">
            {question.options.map((option, position) => (
              <li
                key={option.id}
                className={`rounded-lg border p-4 ${option.is_correct ? "border-green-300 bg-green-50" : question.selected_options.includes(option.id) ? "border-red-300 bg-red-50" : "border-gray-200"}`}
              >
                <p className="whitespace-pre-wrap text-sm leading-6">
                  {String.fromCharCode(65 + position)}. {option.text}
                </p>
                <QuestionImage
                  url={option.image}
                  alt={`Option ${String.fromCharCode(65 + position)} diagram`}
                />
                <p className="mt-2 text-xs font-semibold text-gray-600">
                  {option.is_correct ? "Correct answer" : ""}
                  {option.is_correct &&
                  question.selected_options.includes(option.id)
                    ? " · "
                    : ""}
                  {question.selected_options.includes(option.id)
                    ? "Your selection"
                    : ""}
                </p>
              </li>
            ))}
          </ol>
          {question.explanation && (
            <div className="mt-5 rounded-lg bg-gray-50 p-4">
              <h3 className="text-sm font-semibold text-brand-navy">
                Explanation
              </h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-gray-600">
                {question.explanation}
              </p>
            </div>
          )}
          <div className="mt-5 flex justify-between">
            <button
              type="button"
              className={secondary}
              disabled={index === 0}
              onClick={() => onGo(index - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              className={secondary}
              disabled={index >= attempt.questions.length - 1}
              onClick={() => onGo(index + 1)}
            >
              Next
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
