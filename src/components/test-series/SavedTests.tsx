"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FiBookmark, FiStar } from "react-icons/fi";
import type { SavedTest } from "@/lib/test-community";
import type { TestPage } from "@/lib/test-series";
import {
  getSavedTests,
  removeSavedTest,
} from "@/services/test-community.service";
import { attemptRoutes } from "@/lib/test-attempt";
import { ModuleGate, usePermissions } from "./PermissionsProvider";
import { card, ErrorNote, errorText, Pagination, secondary } from "./TestUI";
import AttemptButton from "./AttemptButton";
import TestCreator from "./TestCreator";

function SavedList() {
  const access = usePermissions();
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<TestPage<SavedTest> | null>(null);
  const [loading, setLoading] = useState(true);
  const [removing, setRemoving] = useState<number | null>(null);
  const lock = useRef(false);
  const [error, setError] = useState("");
  const userId = access.account?.id;
  const role = access.account?.profile_type?.trim().toLowerCase();
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const result = await getSavedTests(page, controller.signal);
        if (!controller.signal.aborted) setData(result);
      } catch (error) {
        if (!controller.signal.aborted) setError(errorText(error));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [page, revision, userId]);
  return (
    <section>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-brand-navy">
            <FiBookmark aria-hidden="true" />
            Saved tests
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            Tests you bookmarked to attempt later.
          </p>
        </div>
        <Link
          href={
            role === "admin" || role === "staff"
              ? "/admin/test-series"
              : attemptRoutes(access.account?.profile_type).catalog
          }
          className={secondary}
        >
          Browse tests
        </Link>
      </div>
      <ErrorNote message={error} />
      {error && (
        <button
          type="button"
          className={secondary}
          onClick={() => setRevision((v) => v + 1)}
        >
          Try again
        </button>
      )}
      {loading ? (
        <p role="status">Loading saved tests…</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {!data?.data.length && !error && (
            <p className={card}>You have not saved any tests yet.</p>
          )}
          {data?.data.map((record) => {
            const series = record.test_series_detail;
            return (
              <article key={record.id} className={`${card} flex flex-col`}>
                <h2 className="font-semibold text-brand-navy">
                  {series?.name ?? record.test_series.name}
                </h2>
                <TestCreator creator={series?.created_by} className="mt-2" />
                {series ? (
                  <>
                    <p className="mt-2 text-xs font-medium text-brand-orange">
                      {[series.category?.name, series.sub_category?.name]
                        .filter(Boolean)
                        .join(" / ")}
                    </p>
                    <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-sm leading-6 text-gray-500">
                      {series.description}
                    </p>
                    <p className="my-4 text-xs text-gray-500">
                      {series.question_count} questions ·{" "}
                      {series.duration_minutes == null
                        ? "No time limit"
                        : `${series.duration_minutes} minutes`}
                    </p>
                    <p className="mb-4 inline-flex items-center gap-1.5 text-xs text-gray-500">
                      <FiStar aria-hidden="true" className="text-amber-500" />
                      {series.rating_count
                        ? `${Number(series.average_rating ?? 0).toFixed(1)} (${series.rating_count})`
                        : "No ratings yet"}
                    </p>
                  </>
                ) : (
                  <p className="my-4 text-sm text-gray-500">
                    This test is currently unavailable.
                  </p>
                )}
                <div className="mt-auto flex flex-wrap items-start gap-2 border-t border-gray-100 pt-4">
                  {series && (role === "student" || role === "parent") && (
                    <AttemptButton series={series} />
                  )}
                  {series && (
                    <Link
                      className={secondary}
                      href={`/test-series/${series.id}`}
                    >
                      View test
                    </Link>
                  )}
                  <button
                    type="button"
                    className={secondary}
                    disabled={removing !== null}
                    onClick={async () => {
                      if (lock.current) return;
                      lock.current = true;
                      setRemoving(record.id);
                      setError("");
                      try {
                        await removeSavedTest(record.id);
                        if (data?.data.length === 1 && page > 1)
                          setPage(page - 1);
                        else setRevision((v) => v + 1);
                      } catch (error) {
                        setError(errorText(error));
                      } finally {
                        lock.current = false;
                        setRemoving(null);
                      }
                    }}
                  >
                    {removing === record.id ? "Removing…" : "Remove from saved"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {data && !error && (
        <Pagination
          count={data.data.length}
          info={data.info}
          busy={loading || removing !== null}
          onPage={setPage}
        />
      )}
    </section>
  );
}
export default function SavedTests() {
  return (
    <ModuleGate>
      <SavedList />
    </ModuleGate>
  );
}
