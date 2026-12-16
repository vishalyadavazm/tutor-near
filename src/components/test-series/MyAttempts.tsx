"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { AttemptSummary } from "@/lib/test-attempt";
import { attemptRoutes } from "@/lib/test-attempt";
import { isReattempt } from "@/lib/test-attempt";
import type { TestPage } from "@/lib/test-series";
import { getMyAttemptPage } from "@/services/test-attempt.service";
import { ModuleGate, usePermissions } from "./PermissionsProvider";
import {
  card,
  ErrorNote,
  errorText,
  Pagination,
  primary,
  secondary,
} from "./TestUI";

function Attempts() {
  const access = usePermissions();
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [records, setRecords] = useState<TestPage<AttemptSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const userId = access.account?.id;
  const routes = attemptRoutes(access.account?.profile_type);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        if (!userId) throw new Error("Sign in again to load your attempts.");
        const data = await getMyAttemptPage(userId, page, controller.signal);
        if (!controller.signal.aborted) setRecords(data);
      } catch (error) {
        if (!controller.signal.aborted) setError(errorText(error));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [userId, page, revision]);
  return (
    <main>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-brand-navy">My test attempts</h1>
        <Link href={routes.catalog} className={primary}>
          Browse tests
        </Link>
      </div>
      <ErrorNote message={error} />
      {error && (
        <button
          type="button"
          className={secondary}
          onClick={() => setRevision((value) => value + 1)}
        >
          Try again
        </button>
      )}
      {loading ? (
        <p role="status">Loading attempts…</p>
      ) : (
        !error && (
          <div className="space-y-4">
            {!records?.data.length && (
              <p className={card}>You have not attempted any tests yet.</p>
            )}
            {records?.data.map((attempt) => (
              <article
                key={attempt.id}
                className={`${card} flex flex-wrap items-center justify-between gap-4`}
              >
                <div>
                  <h2 className="font-semibold text-brand-navy">
                    {attempt.test_series.name}
                  </h2>
                  <p className="mt-2 text-sm text-gray-500">
                    {attempt.attempt_number != null
                      ? `Attempt ${attempt.attempt_number} · `
                      : ""}
                    {attempt.status === "in_progress"
                      ? "In progress"
                      : attempt.status === "time_up"
                        ? "Time completed"
                        : "Submitted"}
                    {attempt.score != null
                      ? ` · Score ${attempt.score} / ${attempt.total_marks ?? "—"}`
                      : ""}
                  </p>
                  {isReattempt(attempt) && (
                    <p className="mt-1 text-xs text-gray-500">
                      Practice re-attempt · Not ranked
                    </p>
                  )}
                </div>
                {attempt.can_open !== false && (
                  <Link
                    className={secondary}
                    href={`${routes.attempts}/${attempt.id}`}
                  >
                    {attempt.status === "in_progress"
                      ? "Resume test"
                      : "View result"}
                  </Link>
                )}
              </article>
            ))}
          </div>
        )
      )}
      {records && !error && (
        <Pagination
          count={records.data.length}
          info={records.info}
          busy={loading}
          onPage={setPage}
        />
      )}
    </main>
  );
}
export default function MyAttempts() {
  return (
    <ModuleGate module="test_attempt" action="read">
      <Attempts />
    </ModuleGate>
  );
}
