"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { startAttempt } from "@/services/test-attempt.service";
import type { TestSeries } from "@/lib/test-series";
import { ownsTest } from "@/lib/test-series";
import { attemptFinished, attemptRoutes } from "@/lib/test-attempt";
import { requestExamFullscreen, releaseExamFullscreen } from "@/lib/exam-focus";
import { usePermissions } from "./PermissionsProvider";
import { ErrorNote, errorText, primary, secondary, TestModal } from "./TestUI";

export default function AttemptButton({
  series,
  className = "",
  buttonClassName = "",
}: {
  series: TestSeries;
  className?: string;
  buttonClassName?: string;
}) {
  const access = usePermissions();
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [completed, setCompleted] = useState<{
    id: number;
    userId: number;
    testId: number;
  } | null>(null);
  const lock = useRef(false);
  const previous =
    completed?.userId === access.account?.id && completed?.testId === series.id
      ? completed
      : null;
  function viewResult() {
    if (!previous || !access.can("test_attempt", "read")) return;
    router.push(
      `${attemptRoutes(access.account?.profile_type).attempts}/${previous.id}`,
    );
  }
  const teacherOwnTest =
    access.account?.profile_type?.trim().toLowerCase() === "teacher" &&
    ownsTest(series, access.email, access.account?.id);
  const allowed =
    access.can("test_attempt", "create") &&
    access.can("test_attempt", "read") &&
    access.can("test_attempt", "update");
  const eligible =
    series.is_published &&
    series.is_active &&
    series.question_count > 0 &&
    !teacherOwnTest;
  async function start() {
    if (lock.current || !allowed || !eligible || !access.account?.id) return;
    lock.current = true;
    setBusy(true);
    setError("");
    let transferFullscreen = false;
    try {
      await requestExamFullscreen();
      const attempt = await startAttempt(series.id);
      if (attempt.user.id !== access.account?.id)
        throw new Error(
          "The returned attempt does not belong to your account.",
        );
      if (attemptFinished(attempt)) {
        setCompleted({
          id: attempt.id,
          userId: attempt.user.id,
          testId: series.id,
        });
        return;
      }
      router.push(
        `${attemptRoutes(access.account?.profile_type).attempts}/${attempt.id}`,
      );
      transferFullscreen = true;
      setConfirm(false);
    } catch (error) {
      setError(errorText(error));
    } finally {
      if (!transferFullscreen) await releaseExamFullscreen();
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div className={className}>
      <button
        type="button"
        className={`${primary} ${buttonClassName}`}
        disabled={
          busy ||
          (previous
            ? !access.can("test_attempt", "read")
            : !allowed || !eligible || !access.account?.id)
        }
        onClick={() => {
          if (previous) {
            viewResult();
            return;
          }
          if (!allowed || !eligible || !access.account?.id) return;
          setError("");
          setConfirm(true);
        }}
      >
        {previous
          ? "View result"
          : series.is_attempted
            ? "Re-attempt test"
            : "Attempt test"}
      </button>
      {previous && !confirm && (
        <p role="status" className="mt-2 text-xs text-gray-500">
          You have already attempted this test.
        </p>
      )}
      {!series.is_active && (
        <p className="mt-2 text-xs text-gray-500">
          This test is inactive and cannot be attempted.
        </p>
      )}
      {!allowed && !previous && (
        <p className="mt-2 text-xs text-gray-500">
          Ask your administrator to enable test attempt create, read and update
          access.
        </p>
      )}
      {allowed && !access.account?.id && (
        <p className="mt-2 text-xs text-gray-500">
          Sign in again to refresh your account details.
        </p>
      )}
      {!series.question_count && (
        <p className="mt-2 text-xs text-gray-500">
          No questions available yet.
        </p>
      )}
      {confirm && (
        <TestModal
          title={series.name}
          busy={busy}
          onClose={() => setConfirm(false)}
        >
          {previous ? (
            <div
              role="status"
              className="rounded-xl border border-orange-100 bg-orange-50 p-4"
            >
              <p className="text-sm font-semibold text-brand-navy">
                You have already attempted this test.
              </p>
              <p className="mt-2 text-sm leading-6 text-gray-600">
                View your previous result to review your score and answers.
              </p>
            </div>
          ) : (
            <>
              <p className="text-sm leading-7 text-gray-600">
                {series.question_count} questions ·{" "}
                {series.duration_minutes == null
                  ? "No time limit"
                  : `${series.duration_minutes} minutes`}
                . Your timer starts when you begin. Answers are saved as you
                select them.
              </p>
              <p className="mt-3 text-sm leading-7 text-gray-600">
                {series.is_attempted
                  ? "You have already completed this test. A new re-attempt starts a new timer with no answers carried over. It is for practice and will not change your leaderboard rank. An unfinished attempt resumes with its remaining time."
                  : "Your first attempt counts toward the leaderboard. Later attempts are for practice and do not change your rank. You can resume an unfinished attempt while time remains."}
              </p>
            </>
          )}
          {!previous && (
            <p className="mt-3 rounded-lg bg-orange-50 p-3 text-sm leading-6 text-orange-800">
              Full screen is required. Leaving full screen or switching away
              locks the questions. Your timer continues until the test is
              submitted.
            </p>
          )}
          <ErrorNote message={error} />
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <button
              type="button"
              disabled={busy}
              className={secondary}
              onClick={() => setConfirm(false)}
            >
              Cancel
            </button>
            {previous ? (
              <button
                type="button"
                className={primary}
                disabled={!access.can("test_attempt", "read")}
                onClick={viewResult}
              >
                View result
              </button>
            ) : (
              <button
                type="button"
                disabled={busy || !allowed || !eligible || !access.account?.id}
                className={primary}
                onClick={() => void start()}
              >
                {busy ? "Opening…" : "Start / resume test"}
              </button>
            )}
          </div>
        </TestModal>
      )}
    </div>
  );
}
