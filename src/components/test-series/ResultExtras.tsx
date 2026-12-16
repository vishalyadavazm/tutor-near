"use client";

import { useEffect, useState } from "react";
import type { TestAttempt } from "@/lib/test-attempt";
import type { TestSeries } from "@/lib/test-series";
import { getTestRecord } from "@/services/test-series.service";
import { usePermissions } from "./PermissionsProvider";
import { ErrorNote, errorText, secondary } from "./TestUI";
import TestEngagement from "./TestEngagement";
import { FeedbackButton } from "./TestFeedback";
import AttemptButton from "./AttemptButton";
import TestCreator from "./TestCreator";

export default function ResultExtras({ attempt }: { attempt: TestAttempt }) {
  const access = usePermissions();
  const [series, setSeries] = useState<TestSeries | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void getTestRecord("series", attempt.test_series.id, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setSeries(value);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setError(errorText(error));
      });
    return () => controller.abort();
  }, [attempt.test_series.id, access.account?.id, revision]);
  return (
    <section
      aria-label="Test actions"
      className="my-5 space-y-4 rounded-2xl border border-gray-200 bg-white p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-brand-navy">
          Share your experience
        </h2>
        <FeedbackButton
          test={attempt.test_series}
          attemptId={attempt.id}
          questions={attempt.questions}
        />
      </div>
      {series && (
        <>
          <TestCreator creator={series.created_by} />
          <TestEngagement series={series} finished />
          <div className="flex flex-wrap items-center gap-3 border-t border-gray-100 pt-4">
            <AttemptButton series={{ ...series, is_attempted: true }} />
            <p className="text-xs text-gray-500">
              Re-attempt for practice. Your first-attempt rank stays unchanged.
            </p>
          </div>
        </>
      )}
      {!series && !error && (
        <p role="status" className="text-xs text-gray-500">
          Loading test actions…
        </p>
      )}
      {error && (
        <>
          <ErrorNote message={error} />
          <button
            type="button"
            className={secondary}
            onClick={() => {
              setError("");
              setRevision((v) => v + 1);
            }}
          >
            Reload test actions
          </button>
        </>
      )}
    </section>
  );
}
