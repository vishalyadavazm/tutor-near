"use client";

import { useState } from "react";
import Link from "next/link";
import { FiBookOpen, FiPlus } from "react-icons/fi";
import { usePermissions } from "@/components/test-series/PermissionsProvider";
import SeriesForm from "@/components/test-series/SeriesForm";
import { primary, secondary } from "@/components/test-series/TestUI";

export default function TeacherTestSeries({
  className = "",
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const access = usePermissions();
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState(false);
  if (
    access.loading ||
    access.error ||
    access.account?.profile_type?.trim().toLowerCase() !== "teacher"
  )
    return null;

  const canRead = access.can("test_series", "read");
  const canCreate = access.can("test_series", "create");
  return (
    <section
      aria-label="Teacher test series"
      className={`rounded-2xl border border-gray-200 bg-white p-5 ${className}`}
    >
      <div
        className={
          compact
            ? "flex flex-col gap-4"
            : "flex flex-col justify-between gap-4 sm:flex-row sm:items-center"
        }
      >
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-brand-orange">
            <FiBookOpen className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-brand-navy">
              My test series
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              {canCreate
                ? "Manage your own tests or explore published tests from other teachers."
                : canRead
                  ? "View your own tests and explore published tests from other teachers."
                  : "Keep your saved tests and feedback in one place."}
            </p>
          </div>
        </div>
        <div
          className={`flex shrink-0 flex-wrap gap-2 ${compact ? "flex-col" : ""}`}
        >
          <Link href="/test-series/saved" className={secondary}>
            Saved tests
          </Link>
          <Link href="/test-series/feedback" className={secondary}>
            Test feedback
          </Link>
          {canRead && (
            <Link href="/test-series" className={secondary}>
              Browse all tests
            </Link>
          )}
          {canRead && (
            <Link href="/test-series/mine" className={secondary}>
              My test series
            </Link>
          )}
          {(access.can("test_sub_category", "read") ||
            access.can("test_sub_category", "create")) && (
            <Link href="/test-series/sub-categories" className={secondary}>
              My subcategories
            </Link>
          )}
          {access.can("test_attempt", "read") && (
            <Link href="/test-series/attempts" className={secondary}>
              My attempts
            </Link>
          )}
          {canCreate && (
            <button
              type="button"
              className={primary}
              onClick={() => {
                setCreated(false);
                setCreating(true);
              }}
            >
              <FiPlus className="h-4 w-4" aria-hidden="true" />
              Create test series
            </button>
          )}
        </div>
      </div>
      {created && (
        <p
          role="status"
          className="mt-4 rounded-lg bg-orange-50 px-3 py-2 text-sm text-gray-700"
        >
          {canRead ? (
            <>
              Draft created.{" "}
              <Link
                href="/test-series/mine"
                className="font-semibold text-brand-orange hover:underline"
              >
                Open my test series
              </Link>{" "}
              to add questions and publish when ready.
            </>
          ) : (
            "Draft created. Ask your administrator for test series read access to open it and add questions."
          )}
        </p>
      )}
      {creating && (
        <SeriesForm
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            setCreated(true);
          }}
        />
      )}
    </section>
  );
}
