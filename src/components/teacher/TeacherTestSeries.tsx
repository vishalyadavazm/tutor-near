"use client";

import { useState } from "react";
import Link from "next/link";
import { FiBookOpen, FiPlus } from "react-icons/fi";
import { usePermissions } from "@/components/test-series/PermissionsProvider";
import SeriesForm from "@/components/test-series/SeriesForm";
import { primary, secondary } from "@/components/test-series/TestUI";

export default function TeacherTestSeries({
  className = "",
}: {
  className?: string;
}) {
  const access = usePermissions();
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState(false);
  if (
    access.loading ||
    access.error ||
    access.account?.profile_type?.trim().toLowerCase() !== "teacher" ||
    !access.can("test_series", "create")
  )
    return null;

  const canRead = access.can("test_series", "read");
  return (
    <section
      aria-label="Create teacher test series"
      className={`rounded-2xl border border-gray-100 bg-white p-5 ${className}`}
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-brand-orange">
            <FiBookOpen className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-brand-navy">
              Test series
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Create practice tests with questions and answer keys.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {canRead && (
            <Link href="/test-series" className={secondary}>
              View test series
            </Link>
          )}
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
                href="/test-series"
                className="font-semibold text-brand-orange hover:underline"
              >
                Open Test Series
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
