"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Select from "@/components/ui/Select";
import type { AttemptStatus, AttemptSummary } from "@/lib/test-attempt";
import { attemptRoutes } from "@/lib/test-attempt";
import type { TestPage, TestRef } from "@/lib/test-series";
import { getLeaderboardPage } from "@/services/test-attempt.service";
import { ModuleGate, usePermissions } from "./PermissionsProvider";
import {
  ErrorNote,
  errorText,
  Pagination,
  secondary,
  TestModal,
} from "./TestUI";

const statusLabels: Record<AttemptStatus, string> = {
  submitted: "Submitted",
  time_up: "Time completed",
  in_progress: "In progress",
};

export function candidateName(attempt: AttemptSummary): string {
  const name = attempt.user_name?.trim() || attempt.user.name?.trim();
  // Older responses may put an email in user.name; the public table shows names only.
  return name && !name.includes("@") ? name : "Candidate";
}

export function TestLeaderboard({ series }: { series: TestRef }) {
  const access = usePermissions();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<AttemptStatus | "">("");
  const [revision, setRevision] = useState(0);
  const [records, setRecords] = useState<TestPage<AttemptSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const accountId = access.account?.id;
  const participant = ["student", "parent", "teacher"].includes(
    access.account?.profile_type?.trim().toLowerCase() ?? "",
  );
  const routes = attemptRoutes(access.account?.profile_type);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const response = await getLeaderboardPage(
          series.id,
          page,
          status || undefined,
          controller.signal,
        );
        if (!controller.signal.aborted) setRecords(response);
      } catch (error) {
        if (!controller.signal.aborted) setError(errorText(error));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [series.id, page, status, revision, accountId]);
  const ranked = records?.data[0]?.total_ranked;
  return (
    <section aria-label="Test leaderboard">
      <p className="mb-4 text-sm leading-6 text-gray-500">
        Only first attempts count toward the leaderboard. Equal scores share a
        rank. Unfinished attempts are unranked.
      </p>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Select
          aria-label="Attempt status"
          value={status}
          onValueChange={(value) => {
            setStatus(value as AttemptStatus | "");
            setPage(1);
          }}
          options={[
            { value: "", label: "All attempts" },
            { value: "submitted", label: "Submitted" },
            { value: "time_up", label: "Time completed" },
            { value: "in_progress", label: "In progress" },
          ]}
        />
        <button
          type="button"
          className={secondary}
          disabled={loading}
          onClick={() => setRevision((value) => value + 1)}
        >
          Refresh
        </button>
      </div>
      <ErrorNote message={error} />
      {loading ? (
        <p role="status" className="py-6 text-sm text-gray-500">
          Loading leaderboard…
        </p>
      ) : (
        !error && (
          <>
            {ranked !== undefined && (
              <p className="mb-3 text-xs text-gray-500">
                {ranked} ranked candidate{ranked === 1 ? "" : "s"}
              </p>
            )}
            {!records?.data.length ? (
              <p className="rounded-xl border border-gray-200 p-6 text-sm text-gray-500">
                No attempts match this filter yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-gray-200">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">
                    {series.name} leaderboard, ordered by score
                  </caption>
                  <thead className="bg-gray-50 text-xs text-gray-500">
                    <tr>
                      {[
                        "Rank",
                        "Candidate",
                        "Score",
                        "Correct",
                        "Wrong",
                        "Skipped",
                        "Status",
                        "",
                      ].map((label, index) => (
                        <th
                          key={index}
                          scope="col"
                          className="whitespace-nowrap px-3 py-3 font-medium"
                        >
                          {label || (
                            <span className="sr-only">Your result</span>
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {records.data.map((attempt) => {
                      const own = !!accountId && attempt.user.id === accountId;
                      const finished = attempt.status !== "in_progress";
                      return (
                        <tr
                          key={attempt.id}
                          className={own ? "bg-orange-50/60" : "bg-white"}
                        >
                          <td className="px-3 py-4 font-semibold text-brand-navy">
                            {finished ? (attempt.rank ?? "—") : "—"}
                          </td>
                          <th
                            scope="row"
                            className="min-w-36 px-3 py-4 font-medium text-brand-navy"
                          >
                            {candidateName(attempt)}
                            {own && (
                              <span className="ml-2 rounded-full bg-orange-100 px-2 py-0.5 text-[10px] text-orange-700">
                                You
                              </span>
                            )}
                          </th>
                          <td className="whitespace-nowrap px-3 py-4 font-semibold">
                            {finished && attempt.score != null
                              ? `${attempt.score} / ${attempt.total_marks ?? "—"}`
                              : "—"}
                          </td>
                          <td className="px-3 py-4">
                            {finished ? (attempt.correct_count ?? "—") : "—"}
                          </td>
                          <td className="px-3 py-4">
                            {finished ? (attempt.wrong_count ?? "—") : "—"}
                          </td>
                          <td className="px-3 py-4">
                            {finished ? (attempt.skipped_count ?? "—") : "—"}
                          </td>
                          <td className="whitespace-nowrap px-3 py-4 text-xs text-gray-500">
                            {statusLabels[attempt.status]}
                          </td>
                          <td className="px-3 py-4">
                            {own &&
                              participant &&
                              attempt.can_open === true && (
                                <Link
                                  className="whitespace-nowrap text-xs font-semibold text-brand-orange hover:underline"
                                  href={`${routes.attempts}/${attempt.id}`}
                                >
                                  {finished ? "View result" : "Resume"}
                                </Link>
                              )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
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
    </section>
  );
}

export default function LeaderboardButton({
  series,
  className = "",
}: {
  series: TestRef;
  className?: string;
}) {
  const access = usePermissions();
  const [open, setOpen] = useState(false);
  if (!access.can("test_attempt", "read")) return null;
  return (
    <>
      <button
        type="button"
        className={`${secondary} ${className}`}
        onClick={() => setOpen(true)}
      >
        Leaderboard
      </button>
      {open && (
        <TestModal
          title={`Leaderboard · ${series.name}`}
          onClose={() => setOpen(false)}
        >
          <ModuleGate module="test_attempt" action="read">
            <TestLeaderboard series={series} />
          </ModuleGate>
        </TestModal>
      )}
    </>
  );
}
