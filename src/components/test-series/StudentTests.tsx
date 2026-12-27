"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FiCheckCircle, FiClock, FiFileText, FiSearch } from "react-icons/fi";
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
import TestEngagement from "./TestEngagement";
import { FeedbackButton } from "./TestFeedback";
import TestCreator from "./TestCreator";
import TestCatalogFilters from "./TestCatalogFilters";
import {
  defaultTestFilters,
  testCatalogConditions,
  testCatalogSort,
} from "@/lib/test-catalog";

export function isStudentAccount(profileType?: string): boolean {
  return ["student", "parent"].includes(
    profileType?.trim().toLowerCase() ?? "",
  );
}

function Catalog({
  preview = false,
  creatorId,
  creatorName,
  initialSubCategory = "",
}: {
  preview?: boolean;
  creatorId?: number;
  creatorName?: string;
  initialSubCategory?: string;
}) {
  const access = usePermissions();
  const teacherProfile = creatorId !== undefined;
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({
    ...defaultTestFilters,
    subCategory: initialSubCategory,
  });
  const list = useTestList(
    "series",
    {
      page,
      per_page: preview ? 3 : 10,
      ...(!preview ? { sort: testCatalogSort(filters.sort) } : {}),
      filter: [
        "is_published:eq:true",
        teacherProfile ? `created_by:eq:${creatorId}` : "",
        query,
        ...testCatalogConditions(filters),
      ]
        .filter(Boolean)
        .join(","),
    },
    access.can("test_series", "read"),
  );
  const heading =
    preview || teacherProfile ? (
      <h2 className="text-lg font-semibold text-brand-navy">Test series</h2>
    ) : (
      <h1 className="text-2xl font-bold text-brand-navy">Test series</h1>
    );
  const published = list.data.filter(
    (series) =>
      series.is_published &&
      (!teacherProfile || series.created_by?.id === creatorId),
  );
  return (
    <section
      id={teacherProfile ? "teacher-test-series" : undefined}
      aria-label={
        teacherProfile ? "Test series by this teacher" : "Published test series"
      }
      className={
        teacherProfile
          ? "scroll-mt-24 rounded-xl border border-[#E6EBF2] bg-white p-4 shadow-sm sm:p-5"
          : preview
            ? `${card} mb-5`
            : ""
      }
    >
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          {heading}
          <p className="mt-1 text-sm text-gray-500">
            {teacherProfile
              ? `Published tests by ${creatorName || "this teacher"}. Practice and track your results.`
              : "Practice with published tests and track your results."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {preview && access.can("test_attempt", "read") && (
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
          className={
            teacherProfile
              ? "mb-4 flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-2"
              : "mb-5 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"
          }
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
          <div className="relative min-w-44 flex-1">
            <FiSearch
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              aria-label={
                teacherProfile
                  ? "Search this teacher's tests"
                  : "Search published tests"
              }
              placeholder="Search tests by name"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className={`${input} !mt-0 !border-transparent !bg-slate-50 !pl-9`}
            />
          </div>
          <button type="submit" className={`${primary} !rounded-lg`}>
            Search
          </button>
          <button
            type="button"
            className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-500 transition hover:bg-slate-50 hover:text-brand-navy focus-visible:outline-2 focus-visible:outline-brand-orange"
            onClick={() => {
              setSearch("");
              setQuery("");
              setFilters({ ...defaultTestFilters });
              setPage(1);
              setError("");
            }}
          >
            Reset
          </button>
          <TestCatalogFilters
            value={filters}
            onChange={(value) => {
              setFilters(value);
              setPage(1);
            }}
            creatorId={creatorId}
          />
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
          <div
            className={`grid items-stretch gap-4 md:grid-cols-2 ${teacherProfile ? "" : "xl:grid-cols-3"}`}
          >
            {!published.length && (
              <p className="py-5 text-sm text-gray-500">
                {teacherProfile
                  ? query
                    ? "No tests match your search."
                    : "This teacher hasn't published any tests yet."
                  : "No published tests available."}
              </p>
            )}
            {published.map((series) => (
              <article
                key={series.id}
                className={`flex h-full min-w-0 flex-col border border-slate-200 bg-white transition-shadow hover:border-orange-200 ${teacherProfile ? "rounded-xl p-4" : "rounded-2xl p-5 shadow-sm hover:shadow-md"}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="rounded-md bg-orange-50 px-2 py-1 text-[11px] font-semibold text-orange-700">
                    {[series.category?.name, series.sub_category?.name]
                      .filter(Boolean)
                      .join(" / ")}
                  </p>
                  {!series.is_active && <Flag>Inactive</Flag>}
                  {series.is_active && series.is_attempted && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600">
                      <FiCheckCircle
                        aria-hidden="true"
                        className="h-3.5 w-3.5"
                      />
                      Attempted
                    </span>
                  )}
                </div>
                <h3
                  className={`mt-3 line-clamp-2 font-semibold leading-6 text-brand-navy ${teacherProfile ? "text-sm" : "min-h-12 text-base"}`}
                >
                  <Link
                    href={`/test-series/${series.id}`}
                    className="rounded transition-colors hover:text-brand-orange focus-visible:outline-2 focus-visible:outline-brand-orange"
                  >
                    {series.name}
                  </Link>
                </h3>
                {!teacherProfile && (
                  <TestCreator creator={series.created_by} className="mt-1" />
                )}
                {(!teacherProfile || series.description) && (
                  <p
                    className={`mt-1 line-clamp-2 whitespace-pre-wrap leading-5 text-slate-500 ${teacherProfile ? "text-xs" : "min-h-10 text-sm"}`}
                  >
                    {series.description}
                  </p>
                )}
                <div
                  className={`${teacherProfile ? "my-3" : "my-4"} flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <FiFileText
                      aria-hidden="true"
                      className="h-3.5 w-3.5 text-slate-400"
                    />
                    {series.question_count}{" "}
                    {series.question_count === 1 ? "question" : "questions"}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <FiClock
                      aria-hidden="true"
                      className="h-3.5 w-3.5 text-slate-400"
                    />
                    {series.duration_minutes == null
                      ? "No time limit"
                      : `${series.duration_minutes} min`}
                  </span>
                </div>
                <div className="mt-auto border-t border-slate-100 pt-3">
                  <TestEngagement series={series} compact />
                  <div
                    className={`mt-3 grid items-start gap-2 ${access.can("test_attempt", "read") ? "grid-cols-[minmax(0,1fr)_auto]" : "grid-cols-1"}`}
                  >
                    <AttemptButton
                      series={series}
                      className="min-w-0"
                      buttonClassName="w-full !rounded-lg !px-3 whitespace-nowrap"
                    />
                    <LeaderboardButton
                      series={series}
                      className="!rounded-lg !px-3"
                    />
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      )}
      {!preview && !list.error && (
        <Pagination
          count={list.data.length}
          info={list.info}
          busy={list.loading}
          onPage={setPage}
        />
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

export function TeacherPublishedTests({
  teacherId,
  teacherName,
}: {
  teacherId: number;
  teacherName: string;
}) {
  const access = usePermissions();
  if (
    !Number.isSafeInteger(teacherId) ||
    teacherId < 1 ||
    access.error ||
    !access.can("test_series", "read")
  )
    return null;
  return (
    <Catalog key={teacherId} creatorId={teacherId} creatorName={teacherName} />
  );
}

export function StudentTestSeriesEntry() {
  const access = usePermissions();
  if (!isStudentAccount(access.account?.profile_type)) return null;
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
        <div className="flex flex-wrap gap-2">
          <Link href="/test-series/saved" className={secondary}>
            Saved tests
          </Link>
          <Link href="/test-series/feedback" className={secondary}>
            Test feedback
          </Link>
          {access.can("test_series", "read") && (
            <Link href="/student/test-series" className={primary}>
              Explore tests
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

export default function StudentTests({
  initialSubCategory = "",
}: { initialSubCategory?: string } = {}) {
  return (
    <ModuleGate module="test_series" action="read">
      <Catalog
        key={initialSubCategory}
        initialSubCategory={initialSubCategory}
      />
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
              <p className="text-sm text-brand-orange">
                {series.category.name}
              </p>
              {!series.is_active && <Flag>Inactive</Flag>}
            </div>
            <h1 className="mt-3 text-2xl font-bold text-brand-navy">
              {series.name}
            </h1>
            <TestCreator creator={series.created_by} className="mt-2" />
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
            <div className="my-4">
              <TestEngagement series={series} />
            </div>
            {(series.is_attempted || (series.my_attempt_count ?? 0) > 0) && (
              <FeedbackButton test={series} />
            )}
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
