"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Select from "@/components/ui/Select";
import type { TestCategory, TestSeries } from "@/lib/test-series";
import { canManageTest } from "@/lib/test-series";
import {
  getActiveTestCategories,
  saveTestRecord,
} from "@/services/test-series.service";
import { notifySuccess } from "@/lib/notifications";
import { usePermissions } from "./PermissionsProvider";
import {
  ErrorNote,
  errorText,
  input,
  primary,
  secondary,
  TestModal,
} from "./TestUI";

export default function SeriesForm({
  record,
  onClose,
  onSaved,
}: {
  record?: TestSeries;
  onClose: () => void;
  onSaved: () => void;
}) {
  const access = usePermissions();
  const pathname = usePathname();
  const [name, setName] = useState(record?.name ?? "");
  const [description, setDescription] = useState(record?.description ?? "");
  const [category, setCategory] = useState(
    record?.category.id ? String(record.category.id) : "",
  );
  const [duration, setDuration] = useState(
    record?.duration_minutes == null ? "" : String(record.duration_minutes),
  );
  const [active, setActive] = useState(record?.is_active ?? true);
  const [categories, setCategories] = useState<TestCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const canReadCategories = access.can("test_category", "read");
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setLoadError("");
      if (!canReadCategories) {
        setLoadError(
          "Category read access is needed to select an active category. Contact your administrator.",
        );
        setLoading(false);
        return;
      }
      try {
        const records = await getActiveTestCategories(controller.signal);
        if (!controller.signal.aborted) setCategories(records);
      } catch (error) {
        if (!controller.signal.aborted) setLoadError(errorText(error));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
    // Permission data is refreshed centrally; changes rerun the category read.
  }, [revision, canReadCategories]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    if (
      record
        ? !canManageTest(access.account, record, access.email, "update")
        : !access.can("test_series", "create")
    ) {
      setError("You no longer have permission to save this test.");
      return;
    }
    if (
      !name.trim() ||
      !categories.some((item) => String(item.id) === category)
    ) {
      setError("Enter a name and select an active category.");
      return;
    }
    if (
      duration &&
      (!Number.isInteger(Number(duration)) || Number(duration) <= 0)
    ) {
      setError("Duration must be a positive whole number of minutes.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await saveTestRecord(
        "series",
        {
          name: name.trim(),
          description: description.trim(),
          category: Number(category),
          ...(duration ? { duration_minutes: Number(duration) } : {}),
          is_active: active,
          ...(!record ? { is_published: false } : {}),
        },
        record?.id,
      );
      notifySuccess(
        record
          ? "Test updated."
          : "Draft created. Open the test to add questions.",
        "test-save",
      );
      onSaved();
    } catch (error) {
      setError(errorText(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <TestModal
      title={record ? "Edit test series" : "Add test series"}
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={save}>
        <ErrorNote message={loadError} />
        {loadError && (
          <button
            type="button"
            onClick={() => setRevision((value) => value + 1)}
            className={secondary}
          >
            Retry categories
          </button>
        )}
        {loading && (
          <p role="status" className="mb-4 text-sm text-gray-500">
            Loading categories…
          </p>
        )}
        <fieldset
          disabled={busy || loading || !!loadError}
          className="space-y-4"
        >
          <label className="block text-sm font-medium text-brand-navy">
            Test name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={200}
              required
              className={input}
              placeholder="e.g. SSC CGL Mock 1"
            />
          </label>
          <label className="block text-sm font-medium text-brand-navy">
            Category
            <Select
              aria-label="Test category"
              disabled={busy || loading || !!loadError}
              value={category}
              onValueChange={setCategory}
              options={[
                { value: "", label: "Select an active category" },
                ...categories.map((item) => ({
                  value: item.id,
                  label: item.name,
                })),
              ]}
              className="mt-1.5"
            />
          </label>
          {!loading && !loadError && !categories.length && (
            <div className="rounded-xl border border-orange-100 bg-orange-50 p-4 text-sm text-gray-600">
              <p>Create an active category before adding a test series.</p>
              {access.can("test_category", "create") ? (
                <Link
                  href={
                    pathname.startsWith("/admin/")
                      ? "/admin/test-categories"
                      : "/test-series/categories"
                  }
                  className="mt-2 inline-flex font-semibold text-brand-orange hover:underline"
                >
                  Add a category
                </Link>
              ) : (
                <p className="mt-1">
                  Ask your administrator to add a category.
                </p>
              )}
            </div>
          )}
          <label className="block text-sm font-medium text-brand-navy">
            Description
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              className={input}
            />
          </label>
          <label className="block text-sm font-medium text-brand-navy">
            Duration in minutes
            {record?.duration_minutes == null ? " (optional)" : ""}
            <input
              type="number"
              min={1}
              step={1}
              value={duration}
              onChange={(event) => setDuration(event.target.value)}
              className={input}
              required={record?.duration_minutes != null}
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <input
              type="checkbox"
              checked={active}
              onChange={(event) => setActive(event.target.checked)}
              className="accent-brand-orange"
            />
            Active
          </label>
          {!record && (
            <p className="text-xs text-gray-500">
              New tests are drafts. Add at least one question before publishing.
            </p>
          )}
        </fieldset>
        <ErrorNote message={error} />
        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className={secondary}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={
              busy ||
              loading ||
              !!loadError ||
              !name.trim() ||
              !categories.some((item) => String(item.id) === category)
            }
            className={primary}
          >
            {busy ? "Saving…" : record ? "Save changes" : "Create draft"}
          </button>
        </div>
      </form>
    </TestModal>
  );
}
