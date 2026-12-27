"use client";

import { useEffect, useRef, useState } from "react";
import Select from "@/components/ui/Select";
import {
  canManageSubCategory,
  type TestCategory,
  type TestSubCategory,
} from "@/lib/test-series";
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

export default function SubCategoryForm({
  record,
  onClose,
  onSaved,
}: {
  record?: TestSubCategory;
  onClose: () => void;
  onSaved: () => void;
}) {
  const access = usePermissions();
  const [name, setName] = useState(record?.name ?? "");
  const [category, setCategory] = useState(String(record?.category.id ?? ""));
  const [description, setDescription] = useState(record?.description ?? "");
  const [order, setOrder] = useState(String(record?.order ?? 0));
  const [active, setActive] = useState(record?.is_active ?? true);
  const [options, setOptions] = useState<TestCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const canRead = access.can("test_category", "read");
  const allowed = record
    ? canManageSubCategory(access.account, record, "update")
    : access.can("test_sub_category", "create");
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setLoadError("");
      if (!canRead) {
        setLoadError(
          "Category read access is needed to select an active category.",
        );
        setLoading(false);
        return;
      }
      try {
        const result = await getActiveTestCategories(controller.signal);
        if (!controller.signal.aborted) setOptions(result);
      } catch (error) {
        if (!controller.signal.aborted) setLoadError(errorText(error));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [canRead, revision]);
  // Metadata can still be edited when an unchanged parent category was deactivated.
  const keepCategory = !!record && category === String(record.category.id);
  const validCategory =
    keepCategory || options.some((item) => String(item.id) === category);
  return (
    <TestModal
      title={record ? "Edit subcategory" : "New subcategory"}
      onClose={onClose}
      busy={busy}
    >
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (lock.current) return;
          if (!allowed) {
            setError("You no longer have permission to save this subcategory.");
            return;
          }
          if (
            loading ||
            loadError ||
            !canRead ||
            !validCategory ||
            !name.trim() ||
            name.trim().length > 100 ||
            !Number.isSafeInteger(Number(order)) ||
            Number(order) < 0 ||
            !order.trim()
          ) {
            setError(
              "Enter a name, an active category and a non-negative whole-number order.",
            );
            return;
          }
          lock.current = true;
          setBusy(true);
          setError("");
          try {
            await saveTestRecord(
              "sub-categories",
              {
                name: name.trim(),
                description: description.trim(),
                order: Number(order),
                ...(!keepCategory ? { category: Number(category) } : {}),
                ...(access.account?.is_admin ? { is_active: active } : {}),
              },
              record?.id,
            );
            notifySuccess("Subcategory saved.", "test-subcategory-save");
            onSaved();
          } catch (error) {
            setError(errorText(error));
          } finally {
            lock.current = false;
            setBusy(false);
          }
        }}
      >
        <ErrorNote message={loadError} />
        {loadError && (
          <button
            type="button"
            className={secondary}
            onClick={() => setRevision((value) => value + 1)}
          >
            Retry categories
          </button>
        )}
        {loading && (
          <p role="status" className="mb-4 text-sm text-gray-500">
            Loading categories...
          </p>
        )}
        <fieldset
          disabled={busy || loading || !!loadError || !allowed}
          className="space-y-4"
        >
          <label className="block text-sm font-medium text-brand-navy">
            Category
            <Select
              aria-label="Subcategory category"
              value={category}
              onValueChange={setCategory}
              className="mt-1.5"
              options={[
                { value: "", label: "Select an active category" },
                ...options.map((item) => ({
                  value: item.id,
                  label: item.name,
                })),
                ...(record &&
                !options.some((item) => item.id === record.category.id)
                  ? [
                      {
                        value: record.category.id,
                        label: `${record.category.name} (current)`,
                      },
                    ]
                  : []),
              ]}
            />
          </label>
          <label className="block text-sm font-medium text-brand-navy">
            Subcategory name
            <input
              required
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={input}
              placeholder="e.g. SSC Pre 2027"
            />
          </label>
          <label className="block text-sm font-medium text-brand-navy">
            Description
            <textarea
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className={input}
            />
          </label>
          <label className="block text-sm font-medium text-brand-navy">
            Display order
            <input
              type="number"
              min={0}
              step={1}
              required
              value={order}
              onChange={(event) => setOrder(event.target.value)}
              className={input}
            />
          </label>
          {access.account?.is_admin && (
            <label className="flex items-center gap-2 text-sm text-gray-600">
              <input
                type="checkbox"
                checked={active}
                onChange={(event) => setActive(event.target.checked)}
                className="accent-brand-orange"
              />
              Active
            </label>
          )}
          {!loading && !options.length && !keepCategory && (
            <p className="text-sm text-gray-500">
              Ask an administrator to add an active test category first.
            </p>
          )}
        </fieldset>
        <ErrorNote message={error} />
        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            className={secondary}
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className={primary}
            disabled={
              busy ||
              loading ||
              !!loadError ||
              !allowed ||
              !name.trim() ||
              !validCategory
            }
          >
            {busy ? "Saving..." : "Save subcategory"}
          </button>
        </div>
      </form>
    </TestModal>
  );
}
