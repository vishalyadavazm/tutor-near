"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { startAttempt } from "@/services/test-attempt.service";
import type { TestSeries } from "@/lib/test-series";
import { usePermissions } from "./PermissionsProvider";
import { ErrorNote, errorText, primary, secondary, TestModal } from "./TestUI";

export default function AttemptButton({ series }: { series: TestSeries }) {
  const access = usePermissions();
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const allowed =
    access.can("test_attempt", "create") &&
    access.can("test_attempt", "read") &&
    access.can("test_attempt", "update");
  const eligible =
    series.is_published && series.is_active && series.question_count > 0;
  async function start() {
    if (lock.current || !allowed || !eligible || !access.account?.id) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const attempt = await startAttempt(series.id);
      if (attempt.user.id !== access.account?.id)
        throw new Error(
          "The returned attempt does not belong to your account.",
        );
      router.push(`/student/test-series/attempts/${attempt.id}`);
      setConfirm(false);
    } catch (error) {
      setError(errorText(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div>
      <button
        type="button"
        className={primary}
        disabled={!allowed || !eligible || !access.account?.id}
        onClick={() => {
          if (!allowed || !eligible || !access.account?.id) return;
          setError("");
          setConfirm(true);
        }}
      >
        Attempt test
      </button>
      {!series.is_active && (
        <p className="mt-2 text-xs text-gray-500">
          This test is inactive and cannot be attempted.
        </p>
      )}
      {!allowed && (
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
          <p className="text-sm leading-7 text-gray-600">
            {series.question_count} questions ·{" "}
            {series.duration_minutes == null
              ? "No time limit"
              : `${series.duration_minutes} minutes`}
            . Your timer starts when you begin. Answers are saved as you select
            them.
          </p>
          <p className="mt-3 text-sm leading-7 text-gray-600">
            You can attempt this test once. Resume an unfinished attempt while
            time remains. If you have already finished, your result will open.
          </p>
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
            <button
              type="button"
              disabled={busy || !allowed || !eligible || !access.account?.id}
              className={primary}
              onClick={() => void start()}
            >
              {busy ? "Opening…" : "Start / resume test"}
            </button>
          </div>
        </TestModal>
      )}
    </div>
  );
}
