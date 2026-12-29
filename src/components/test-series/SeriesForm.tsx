"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Select from "@/components/ui/Select";
import type {
  TestCategory,
  TestSeries,
  TestSubCategory,
} from "@/lib/test-series";
import { canManageTest } from "@/lib/test-series";
import {
  getActiveTestCategories,
  getTestSubCategories,
  saveTestRecord,
} from "@/services/test-series.service";
import { notifySuccess } from "@/lib/notifications";
import SubCategoryForm from "./SubCategoryForm";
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
  const [subCategory, setSubCategory] = useState(
    String(record?.sub_category?.id ?? ""),
  );
  const [children, setChildren] = useState<{
    key: string;
    data: TestSubCategory[];
    error: string;
  } | null>(null);
  const [addingSubCategory, setAddingSubCategory] = useState(false);
  const [duration, setDuration] = useState(
    record?.duration_minutes == null ? "" : String(record.duration_minutes),
  );
  const [active, setActive] = useState(record?.is_active ?? true);
  const [categories, setCategories] = useState<TestCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoryError, setCategoryError] = useState("");
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const canReadCategories = access.can("test_category", "read");
  const canReadSubCategories = access.can("test_sub_category", "read");
  const ownerId = access.account?.id;
  const admin = access.account?.is_admin === true;
  const ownerKnown = Number.isSafeInteger(ownerId) && (ownerId ?? 0) > 0;
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setCategoriesLoading(true);
      setCategoryError("");
      if (!canReadCategories) {
        setCategoryError(
          "Category read access is needed to select an active category. Contact your administrator.",
        );
        setCategoriesLoading(false);
        return;
      }
      if (!canReadSubCategories || (!admin && !ownerKnown)) {
        setCategoryError(
          !canReadSubCategories
            ? "Subcategory read access is needed to select your subcategory."
            : "Sign in again to load your own subcategories.",
        );
        setCategoriesLoading(false);
        return;
      }
      try {
        const records = await getActiveTestCategories(controller.signal);
        if (!controller.signal.aborted) setCategories(records);
      } catch (error) {
        if (!controller.signal.aborted) setCategoryError(errorText(error));
      } finally {
        if (!controller.signal.aborted) setCategoriesLoading(false);
      }
    }
    void load();
    return () => controller.abort();
    // Permission data is refreshed centrally; changes rerun the category read.
  }, [
    revision,
    canReadCategories,
    canReadSubCategories,
    ownerId,
    admin,
    ownerKnown,
  ]);

  const childKey = `${category}:${admin}:${ownerId ?? ""}:${canReadSubCategories}:${canReadCategories}:${revision}`;
  const currentChildren = children?.key === childKey ? children : null;
  const childrenLoading = !!category && canReadSubCategories && canReadCategories &&
    (admin || ownerKnown) && !currentChildren;
  const loading = categoriesLoading || childrenLoading;
  const loadError = categoryError || currentChildren?.error || "";
  useEffect(() => {
    if (!category || !canReadCategories || !canReadSubCategories || (!admin && !ownerKnown)) return;
    const controller = new AbortController();
    getTestSubCategories({
      categoryId: Number(category),
      ...(!admin ? { ownerId } : {}),
      activeOnly: true,
    }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setChildren({ key: childKey, data, error: "" });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setChildren({ key: childKey, data: [], error: errorText(error) });
      });
    return () => controller.abort();
  }, [category, canReadCategories, canReadSubCategories, admin, ownerKnown, ownerId, childKey]);

  const choices = (currentChildren?.data ?? []).filter(
    (item) =>
      item.is_active &&
      categories.some((parent) => parent.id === item.category.id) &&
      (admin || item.created_by?.id === ownerId),
  );
  const selected = choices.find(
    (item) =>
      String(item.id) === subCategory && String(item.category.id) === category,
  );
  const unchanged =
    !!record?.sub_category?.id &&
    subCategory === String(record.sub_category.id) &&
    category === String(record.category.id);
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
      loading ||
      !!loadError ||
      !canReadCategories ||
      !canReadSubCategories ||
      (!admin && !ownerKnown) ||
      !name.trim() ||
      (!selected && !unchanged)
    ) {
      setError("Enter a name and select your own active subcategory.");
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
          ...(!unchanged ? { sub_category: Number(subCategory) } : {}),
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
    <>
      {!addingSubCategory && (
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
                Retry options
              </button>
            )}
            {loading && (
              <p role="status" className="mb-4 text-sm text-gray-500">
                {categoriesLoading ? "Loading categories..." : "Loading subcategories..."}
              </p>
            )}
            <fieldset
              disabled={busy || categoriesLoading || !!categoryError}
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
                  disabled={busy || categoriesLoading || !!categoryError}
                  value={category}
                  onValueChange={(value) => {
                    setCategory(value);
                    setSubCategory("");
                  }}
                  options={[
                    { value: "", label: "Select an active category" },
                    ...categories.map((item) => ({
                      value: item.id,
                      label: item.name,
                    })),
                    ...(record &&
                      !categories.some((item) => item.id === record.category.id)
                      ? [
                        {
                          value: record.category.id,
                          label: `${record.category.name} (current)`,
                        },
                      ]
                      : []),
                  ]}
                  className="mt-1.5"
                />
              </label>
              <label className="block text-sm font-medium text-brand-navy">
                Subcategory
                <Select
                  aria-label="Test subcategory"
                  value={subCategory}
                  disabled={!category || childrenLoading || !!currentChildren?.error}
                  onValueChange={setSubCategory}
                  className="mt-1.5"
                  options={[
                    { value: "", label: "Select an active subcategory" },
                    ...choices
                      .filter((item) => String(item.category.id) === category)
                      .map((item) => ({ value: item.id, label: item.name })),
                    ...(unchanged &&
                      !choices.some(
                        (item) => item.id === record?.sub_category?.id,
                      )
                      ? [
                        {
                          value: record!.sub_category!.id,
                          label: `${record!.sub_category!.name} (current)`,
                        },
                      ]
                      : []),
                  ]}
                />
              </label>
              {!loading && !loadError && (
                <div className="rounded-xl border border-orange-100 bg-orange-50 p-3 text-sm text-gray-600">
                  <p>
                    {admin
                      ? "Choose a subcategory, or create one for these tests."
                      : "Tests can be added only in your own active subcategories."}
                  </p>
                  {access.can("test_sub_category", "create") && (
                    <button
                      type="button"
                      onClick={() => setAddingSubCategory(true)}
                      className="mt-2 font-semibold text-brand-orange hover:underline"
                    >
                      New subcategory
                    </button>
                  )}
                  {access.can("test_sub_category", "read") && (
                    <Link
                      href={
                        pathname.startsWith("/admin/")
                          ? "/admin/test-sub-categories"
                          : "/test-series/sub-categories"
                      }
                      className="ml-3 font-semibold text-brand-orange hover:underline"
                    >
                      Manage subcategories
                    </Link>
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
                  New tests are drafts. Add at least one question before
                  publishing.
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
                  (!selected && !unchanged)
                }
                className={primary}
              >
                {busy ? "Saving…" : record ? "Save changes" : "Create draft"}
              </button>
            </div>
          </form>
        </TestModal>
      )}
      {addingSubCategory && (
        <SubCategoryForm
          onClose={() => setAddingSubCategory(false)}
          onSaved={() => {
            setAddingSubCategory(false);
            setRevision((value) => value + 1);
          }}
        />
      )}
    </>
  );
}
