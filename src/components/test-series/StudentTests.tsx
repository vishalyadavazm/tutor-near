"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePermissions, ModuleGate } from "./PermissionsProvider";
import {
  card,
  ErrorNote,
  errorText,
  Flag,
  input,
  Pagination,
  primary,
  secondary,
  useTestList,
} from "./TestUI";
import { getTestRecord, testFilter } from "@/services/test-series.service";
import type { TestSeries } from "@/lib/test-series";
import AttemptButton from "./AttemptButton";
import LeaderboardButton from "./Leaderboard";

export function isStudentAccount(profileType?: string): boolean {
  return ["student", "parent"].includes(
    profileType?.trim().toLowerCase() ?? "",
  );
}

function Catalog({ preview = false }: { preview?: boolean }) {
  const access = usePermissions();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const list = useTestList(
    "series",
    {
      page,
      per_page: preview ? 3 : 10,
      filter: ["is_published:eq:true", query]
        .filter(Boolean)
        .join(","),
    },
    access.can("test_series", "read"),
  );
  const heading = preview ? (
    <h2 className="text-lg font-semibold text-brand-navy">Test series</h2>
  ) : (
    <h1 className="text-2xl font-bold text-brand-navy">Test series</h1>
  );
  const published = list.data.filter((series) => series.is_published);
  return (
    <section
      aria-label="Published test series"
      className={preview ? `${card} mb-5` : ""}
    >
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          {heading}
          <p className="mt-1 text-sm text-gray-500">
            Practice with published tests and track your results.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {access.can("test_attempt", "read") && (
            <Link href="/student/test-series/attempts" className={secondary}>
              My attempts
            </Link>
          )}
          {preview && (
            <Link href="/student/test-series" className={primary}>
              View all tests
            </Link>
          )}
        </div>
      </header>
      {!preview && (
        <form
          className="mb-5 flex flex-wrap gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            try {
              setQuery(testFilter("name", search));
              setPage(1);
              setError("");
            } catch (error) {
              setError(errorText(error));
            }
          }}
        >
          <input
            type="search"
            aria-label="Search published tests"
            placeholder="Search tests by name"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className={`${input} !mt-0 min-w-40 flex-1`}
          />
          <button type="submit" className={primary}>
            Search
          </button>
          <button
            type="button"
            className={secondary}
            onClick={() => {
              setSearch("");
              setQuery("");
              setPage(1);
              setError("");
            }}
          >
            Reset
          </button>
        </form>
      )}
      <ErrorNote message={error || list.error} />
      {list.error && (
        <button type="button" className={secondary} onClick={list.refresh}>
          Try again
        </button>
      )}
      {list.loading ? (
        <p role="status" className="py-6 text-sm text-gray-500">
          Loading tests…
        </p>
      ) : (
        !list.error && (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {!published.length && (
              <p className="py-5 text-sm text-gray-500">
                No published tests available.
              </p>
            )}
            {published.map((series) => (
              <article key={series.id} className={`${card} flex flex-col`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-brand-orange">
                    {series.category?.name}
                  </p>
                  {!series.is_active && <Flag>Inactive</Flag>}
                </div>
                <h3 className="mt-2 text-base font-semibold text-brand-navy">
                  {series.name}
                </h3>
                {series.description && (
                  <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm leading-6 text-gray-500">
                    {series.description}
                  </p>
                )}
                <p className="my-4 text-xs text-gray-500">
                  {series.question_count} questions ·{" "}
                  {series.duration_minutes == null
                    ? "No time limit"
                    : `${series.duration_minutes} minutes`}
                </p>
                <div className="mt-auto flex flex-wrap items-start gap-2 border-t border-gray-100 pt-4">
                  <AttemptButton series={series} />
                  <LeaderboardButton series={series} />
                </div>
              </article>
            ))}
          </div>
        )
      )}
      {!preview && !list.error && (
        <Pagination count={list.data.length} info={list.info} busy={list.loading} onPage={setPage} />
      )}
    </section>
  );
}

export function StudentTestSeriesSection() {
  const access = usePermissions();
  if (
    !isStudentAccount(access.account?.profile_type) ||
    !access.can("test_series", "read") ||
    access.error
  )
    return null;
  return <Catalog preview />;
}

export function StudentTestSeriesEntry() {
  const access = usePermissions();
  if (
    !isStudentAccount(access.account?.profile_type) ||
    !access.can("test_series", "read")
  )
    return null;
  return (
    <section
      aria-label="Test series"
      className="mx-auto max-w-[1400px] px-5 py-4"
    >
      <div
        className={`${card} flex flex-wrap items-center justify-between gap-3`}
      >
        <div>
          <h2 className="text-base font-semibold text-brand-navy">
            Test series
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Take published tests and review your results.
          </p>
        </div>
        <Link href="/student/test-series" className={primary}>
          Explore tests
        </Link>
      </div>
    </section>
  );
}

export default function StudentTests() {
  return (
    <ModuleGate module="test_series" action="read">
      <Catalog />
    </ModuleGate>
  );
}

function Overview({ id }: { id: number }) {
  const [series, setSeries] = useState<TestSeries | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setError("");
      try {
        const value = await getTestRecord("series", id, controller.signal);
        if (!value.is_published)
          throw new Error("This test is not publicly available.");
        if (!controller.signal.aborted) setSeries(value);
      } catch (error) {
        if (!controller.signal.aborted) setError(errorText(error));
      }
    }
    void load();
    return () => controller.abort();
  }, [id, revision]);
  return (
    <main>
      <Link href="/student/test-series" className={secondary}>
        All tests
      </Link>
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
      {!error &&
        (series ? (
          <section className={`${card} mt-5`}>
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-brand-orange">{series.category.name}</p>
              {!series.is_active && <Flag>Inactive</Flag>}
            </div>
            <h1 className="mt-3 text-2xl font-bold text-brand-navy">
              {series.name}
            </h1>
            <p className="my-4 whitespace-pre-wrap text-sm leading-7 text-gray-600">
              {series.description}
            </p>
            <p className="mb-5 text-sm text-gray-500">
              {series.question_count} questions ·{" "}
              {series.duration_minutes == null
                ? "No time limit"
                : `${series.duration_minutes} minutes`}
            </p>
            <AttemptButton series={series} />
            <div className="mt-3">
              <LeaderboardButton series={series} />
            </div>
          </section>
        ) : (
          <p role="status" className="py-8">
            Loading test…
          </p>
        ))}
    </main>
  );
}
export function StudentTestOverview({ id }: { id: number }) {
  return (
    <ModuleGate module="test_series" action="read">
      <Overview key={id} id={id} />
    </ModuleGate>
  );
}
