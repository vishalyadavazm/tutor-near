"use client";

import { useEffect, useRef, useState } from "react";
import Select from "@/components/ui/Select";
import {
  canManageNote,
  type NoteCategory,
  type NoteSubCategory,
} from "@/lib/notes";
import { getNoteChoices, saveNoteRecord } from "@/services/notes.service";
import { usePermissions } from "@/components/test-series/PermissionsProvider";
import {
  ErrorNote,
  errorText,
  input,
  primary,
  secondary,
  TestModal,
} from "@/components/test-series/TestUI";
import { notifySuccess } from "@/lib/notifications";

export default function ReferenceForm({
  kind,
  record,
  onClose,
  onSaved,
}: {
  kind: "categories" | "sub-categories";
  record?: NoteCategory | NoteSubCategory;
  onClose: () => void;
  onSaved: () => void;
}) {
  const access = usePermissions();
  const sub = kind === "sub-categories";
  const existing = record && "category" in record ? record.category : null;
  const [name, setName] = useState(record?.name ?? "");
  const [description, setDescription] = useState(record?.description ?? "");
  const [category, setCategory] = useState(String(existing?.id ?? ""));
  const [order, setOrder] = useState(String(record?.order ?? 0));
  const [active, setActive] = useState(record?.is_active ?? true);
  const [options, setOptions] = useState<NoteCategory[]>([]);
  const [loading, setLoading] = useState(sub);
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const readCategories = access.can("note_category", "read");
  const allowed = canManageNote(
    access.account,
    kind,
    record ? "update" : "create",
    record,
  );
  useEffect(() => {
    if (!sub) return;
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setLoadError("");
      if (!readCategories) {
        setLoadError("Notes category read access is required.");
        setLoading(false);
        return;
      }
      getNoteChoices("categories", controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) setOptions(data);
        })
        .catch((error) => {
          if (!controller.signal.aborted) setLoadError(errorText(error));
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }
    void load();
    return () => controller.abort();
  }, [sub, readCategories, revision]);
  const unchanged = !!existing && String(existing.id) === category;
  return (
    <TestModal
      title={`${record ? "Edit" : "New"} notes ${sub ? "subcategory" : "category"}`}
      busy={busy}
      onClose={onClose}
    >
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (lock.current) return;
          if (!allowed) {
            setError("You no longer have permission to save this item.");
            return;
          }
          if (
            loading ||
            loadError ||
            !name.trim() ||
            !order.trim() ||
            !Number.isSafeInteger(Number(order)) ||
            Number(order) < 0 ||
            (sub &&
              (!readCategories ||
                (!unchanged &&
                  !options.some((item) => String(item.id) === category))))
          ) {
            setError(
              "Enter a name, valid display order and an active category.",
            );
            return;
          }
          lock.current = true;
          setBusy(true);
          setError("");
          try {
            await saveNoteRecord(
              kind,
              {
                name: name.trim(),
                description: description.trim(),
                order: Number(order),
                ...(sub && !unchanged ? { category: Number(category) } : {}),
                ...(access.account?.is_admin ? { is_active: active } : {}),
              },
              record?.id,
            );
            notifySuccess("Notes group saved.", "notes-group-save");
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
          {sub && (
            <label className="block text-sm font-medium text-brand-navy">
              Category
              <Select
                aria-label="Notes parent category"
                value={category}
                onValueChange={setCategory}
                options={[
                  { value: "", label: "Select an active category" },
                  ...options.map((item) => ({
                    value: item.id,
                    label: item.name,
                  })),
                  ...(existing &&
                  !options.some((item) => item.id === existing.id)
                    ? [
                        {
                          value: existing.id,
                          label: `${existing.name} (current)`,
                        },
                      ]
                    : []),
                ]}
                className="mt-1.5"
              />
            </label>
          )}
          <label className="block text-sm font-medium text-brand-navy">
            Name
            <input
              required
              maxLength={100}
              className={input}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={sub ? "e.g. Pre Exam Notes" : "e.g. SSC"}
            />
          </label>
          <label className="block text-sm font-medium text-brand-navy">
            Description
            <textarea
              rows={3}
              className={input}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
          <label className="block text-sm font-medium text-brand-navy">
            Display order
            <input
              type="number"
              min={0}
              step={1}
              required
              className={input}
              value={order}
              onChange={(event) => setOrder(event.target.value)}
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
        </fieldset>
        <ErrorNote message={error} />
        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            className={secondary}
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="submit"
            className={primary}
            disabled={
              busy || loading || !!loadError || !allowed || !name.trim()
            }
          >
            {busy ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </TestModal>
  );
}
