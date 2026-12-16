"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Select from "@/components/ui/Select";
import {
  canManageTest,
  ownsTest,
  type TestCategory,
  type TestSeries,
} from "@/lib/test-series";
import {
  deleteTestRecord,
  getActiveTestCategories,
  testFilter,
} from "@/services/test-series.service";
import { notifySuccess } from "@/lib/notifications";
import { ModuleGate, usePermissions } from "./PermissionsProvider";
import LeaderboardButton from "./Leaderboard";
import AttemptButton from "./AttemptButton";
import TestEngagement from "./TestEngagement";
import TestCreator from "./TestCreator";
import {
  card,
  ConfirmDelete,
  ErrorNote,
  errorText,
  Flag,
  input,
  Pagination,
  primary,
  secondary,
  useTestList,
} from "./TestUI";
import SeriesForm from "./SeriesForm";
import StudentTests from "./StudentTests";

function Tests({
  basePath,
  mineOnly = false,
}: {
  basePath: string;
  mineOnly?: boolean;
}) {
  const access = usePermissions();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [publication, setPublication] = useState("");
  const [searchError, setSearchError] = useState("");
  const [categories, setCategories] = useState<TestCategory[]>([]);
  const [categoryError, setCategoryError] = useState("");
  const [categoryRevision, setCategoryRevision] = useState(0);
  const [editing, setEditing] = useState<TestSeries | "new" | null>(null);
  const [deleting, setDeleting] = useState<TestSeries | null>(null);
  const ownerId = access.account?.id;
  const teacher =
    access.account?.profile_type?.trim().toLowerCase() === "teacher";
  const ownerKnown = Number.isSafeInteger(ownerId) && (ownerId ?? 0) > 0;
  const list = useTestList(
    "series",
    {
      page,
      filter:
        [
          mineOnly && ownerKnown ? `created_by:eq:${ownerId}` : "",
          query,
          category ? `category:eq:${category}` : "",
          publication ? `is_published:eq:${publication}` : "",
        ]
          .filter(Boolean)
          .join(",") || undefined,
    },
    access.can("test_series", "read") && (!mineOnly || ownerKnown),
  );
  const records = mineOnly
    ? list.data.filter((record) => record.created_by?.id === ownerId)
    : list.data;
  const canReadCategories = access.can("test_category", "read");
  useEffect(() => {
    if (!canReadCategories) return;
    const controller = new AbortController();
    async function load() {
      try {
        const result = await getActiveTestCategories(controller.signal);
        if (!controller.signal.aborted) {
          setCategories(result);
          setCategoryError("");
        }
      } catch (error) {
        if (!controller.signal.aborted) setCategoryError(errorText(error));
      }
    }
    void load();
    return () => controller.abort();
  }, [canReadCategories, categoryRevision]);
  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-brand-navy">
            {mineOnly
              ? "My test series"
              : teacher
                ? "All test series"
                : "Test Series"}
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            {mineOnly
              ? "Manage your drafts, published tests, questions and answer keys."
              : "Explore published tests from other creators and manage your own tests."}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/test-series/saved" className={secondary}>
            Saved tests
          </Link>
          <Link
            href={
              basePath.startsWith("/admin/") && access.account?.is_admin
                ? "/admin/test-feedback"
                : "/test-series/feedback"
            }
            className={secondary}
          >
            Test feedback
          </Link>
          {!mineOnly && teacher && access.can("test_series", "read") && (
            <Link href="/test-series/mine" className={secondary}>
              My test series
            </Link>
          )}
          {mineOnly && (
            <Link href="/test-series" className={secondary}>
              Browse all tests
            </Link>
          )}
          {(access.can("test_category", "read") ||
            access.can("test_category", "create")) && (
            <Link
              href={
                basePath.startsWith("/admin/")
                  ? "/admin/test-categories"
                  : "/test-series/categories"
              }
              className={secondary}
            >
              Test categories
            </Link>
          )}
          {access.can("test_series", "create") && (
            <button
              type="button"
              onClick={() => setEditing("new")}
              className={primary}
            >
              Add test series
            </button>
          )}
        </div>
      </div>
      {mineOnly && !ownerKnown && (
        <ErrorNote message="Sign in again to load your own test series." />
      )}
      {access.can("test_series", "read") ? (
        <>
          <form
            className={`${card} mb-5`}
            onSubmit={(event) => {
              event.preventDefault();
              try {
                setQuery(testFilter("name", search));
                setPage(1);
                setSearchError("");
              } catch (error) {
                setSearchError(errorText(error));
              }
            }}
          >
            <div className="flex flex-wrap gap-3">
              <input
                aria-label="Search tests by name"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search tests by name"
                className={`${input} !mt-0 min-w-44 flex-1`}
              />
              {access.can("test_category", "read") && (
                <Select
                  aria-label="Filter test category"
                  value={category}
                  onValueChange={(value) => {
                    setCategory(value);
                    setPage(1);
                  }}
                  options={[
                    { value: "", label: "All categories" },
                    ...categories.map((item) => ({
                      value: item.id,
                      label: item.name,
                    })),
                  ]}
                  className="w-48"
                />
              )}
              <Select
                aria-label="Publication status"
                value={publication}
                onValueChange={(value) => {
                  setPublication(value);
                  setPage(1);
                }}
                options={[
                  { value: "", label: "All visible tests" },
                  { value: "false", label: "Draft" },
                  { value: "true", label: "Published" },
                ]}
                className="w-44"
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
                  setCategory("");
                  setPublication("");
                  setSearchError("");
                  setPage(1);
                  list.refresh();
                }}
              >
                Reset
              </button>
            </div>
            <ErrorNote message={searchError || categoryError} />
            {categoryError && (
              <button
                type="button"
                onClick={() => setCategoryRevision((value) => value + 1)}
                className="text-xs text-brand-orange underline"
              >
                Retry categories
              </button>
            )}
          </form>
          <ErrorNote message={list.error} />
          {list.error && (
            <button type="button" className={secondary} onClick={list.refresh}>
              Try again
            </button>
          )}
          {list.loading ? (
            <p role="status" className="py-8 text-sm text-gray-500">
              Loading tests…
            </p>
          ) : (
            !list.error && (
              <div className="grid gap-5 md:grid-cols-2">
                {records.length === 0 ? (
                  <p className={`${card} md:col-span-2`}>No tests found.</p>
                ) : (
                  records.map((series) => (
                    <article
                      key={series.id}
                      className={`${card} flex flex-col`}
                    >
                      <div className="mb-3 flex flex-wrap gap-2">
                        <Flag active={series.is_published}>
                          {series.is_published ? "Published" : "Draft"}
                        </Flag>
                        {!series.is_active && <Flag>Inactive</Flag>}
                        <span className="px-1 py-1 text-xs text-gray-500">
                          {series.category?.name}
                        </span>
                      </div>
                      <h2 className="text-lg font-semibold text-brand-navy">
                        {series.name}
                      </h2>
                      <TestCreator creator={series.created_by} className="mt-2" />
                      {series.description && (
                        <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm leading-6 text-gray-500">
                          {series.description}
                        </p>
                      )}
                      <p className="my-4 text-xs text-gray-500">
                        {series.question_count}{" "}
                        {series.question_count === 1 ? "question" : "questions"}
                        {series.duration_minutes != null
                          ? ` · ${series.duration_minutes} minutes`
                          : ""}
                      </p>
                      <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-gray-100 pt-4">
                        {teacher &&
                          !ownsTest(series, access.email, ownerId) && (
                            <AttemptButton series={series} />
                          )}
                        <Link
                          href={`${basePath}/${series.id}`}
                          className={primary}
                        >
                          View test →
                        </Link>
                        <LeaderboardButton series={series} />
                        {canManageTest(
                          access.account,
                          series,
                          access.email,
                          "update",
                        ) && (
                          <button
                            type="button"
                            onClick={() => setEditing(series)}
                            className={secondary}
                          >
                            Edit
                          </button>
                        )}
                        {canManageTest(
                          access.account,
                          series,
                          access.email,
                          "delete",
                        ) && (
                          <button
                            type="button"
                            onClick={() => setDeleting(series)}
                            className="text-sm font-semibold text-red-600"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                      <div className="mt-4">
                        <TestEngagement series={series} compact />
                      </div>
                    </article>
                  ))
                )}
              </div>
            )
          )}
          {!list.error && (
            <Pagination
              count={records.length}
              info={list.info}
              busy={list.loading}
              onPage={setPage}
            />
          )}
        </>
      ) : (
        <p className={card}>
          Test browsing is not enabled. You can create a draft if your account
          has create access.
        </p>
      )}
      {editing && (
        <SeriesForm
          record={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            if (editing === "new") {
              setSearch("");
              setQuery("");
              setCategory("");
              setPublication("");
              setSearchError("");
            }
            setEditing(null);
            setPage(1);
            list.refresh();
          }}
        />
      )}
      {deleting && (
        <ConfirmDelete
          title="Delete test"
          description={`Delete “${deleting.name}”? All its questions, options and answer keys will also be deleted.`}
          onClose={() => setDeleting(null)}
          onDelete={async () => {
            if (
              !canManageTest(access.account, deleting, access.email, "delete")
            )
              throw new Error(
                "You no longer have permission to delete this test.",
              );
            await deleteTestRecord("series", deleting.id);
            list.refresh();
            setPage(1);
            notifySuccess("Test deleted.", "test-delete");
          }}
        />
      )}
    </>
  );
}

export default function SeriesList({
  basePath = "/test-series",
  mineOnly = false,
}: {
  basePath?: string;
  mineOnly?: boolean;
}) {
  const access = usePermissions();
  if (
    ["student", "parent"].includes(
      access.account?.profile_type?.toLowerCase() ?? "",
    )
  )
    return <StudentTests />;
  return (
    <ModuleGate module="test_series">
      <Tests
        key={mineOnly ? "mine" : "all"}
        basePath={basePath}
        mineOnly={mineOnly}
      />
    </ModuleGate>
  );
}
