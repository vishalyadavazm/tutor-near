"use client";

import { useEffect, useRef, useState } from "react";
import Select from "@/components/ui/Select";
import {
  canManageNote,
  validateNoteFile,
  type NoteCategory,
  type NoteSubCategory,
  type NoteSettings,
  type StudyNote,
} from "@/lib/notes";
import {
  getNoteChoices,
  getNoteSettings,
  saveNoteRecord,
} from "@/services/notes.service";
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
import ReferenceForm from "./ReferenceForm";

export default function NoteForm({
  record,
  onClose,
  onSaved,
}: {
  record?: StudyNote;
  onClose: () => void;
  onSaved: () => void;
}) {
  const access = usePermissions();
  const [title, setTitle] = useState(record?.title ?? "");
  const [description, setDescription] = useState(record?.description ?? "");
  const [category, setCategory] = useState(String(record?.category.id ?? ""));
  const [subCategory, setSubCategory] = useState(
    String(record?.sub_category.id ?? ""),
  );
  const [file, setFile] = useState<File | null>(null);
  const [published, setPublished] = useState(record?.is_published ?? false);
  const [download, setDownload] = useState(record?.allow_download ?? false);
  const [active, setActive] = useState(record?.is_active ?? true);
  const [options, setOptions] = useState<{
    categories: NoteCategory[];
    children: NoteSubCategory[];
    settings: NoteSettings;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const [addingGroup, setAddingGroup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const allowed = canManageNote(
    access.account,
    "notes",
    record ? "update" : "create",
    record,
  );
  const canRead =
    access.can("notes", "read") && access.can("note_category", "read");
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setLoadError("");
      if (!allowed || !canRead) {
        setLoadError(
          "Notes and category read access are required to upload or edit notes.",
        );
        setLoading(false);
        return;
      }
      Promise.all([
        getNoteChoices("categories", controller.signal),
        getNoteChoices("sub-categories", controller.signal),
        getNoteSettings(controller.signal),
      ])
        .then(([categories, children, settings]) => {
          if (!controller.signal.aborted)
            setOptions({ categories, children, settings });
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
  }, [allowed, canRead, revision]);
  const choices =
    options?.children.filter(
      (item) =>
        item.is_active &&
        String(item.category.id) === category &&
        options.categories.some((parent) => parent.id === item.category.id),
    ) ?? [];
  const unchanged =
    !!record &&
    subCategory === String(record.sub_category.id) &&
    category === String(record.category.id);
  const fileError =
    file && options ? validateNoteFile(file, options.settings) : "";
  return (
    <>
      {!addingGroup && (
        <TestModal
          title={record ? "Edit note" : "Upload note"}
          onClose={onClose}
          busy={busy}
        >
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              if (lock.current) return;
              if (!allowed) {
                setError(
                  "Only Admin or a teacher with notes access can save their notes.",
                );
                return;
              }
              if (
                !canRead ||
                loading ||
                loadError ||
                !options ||
                !title.trim() ||
                (!unchanged &&
                  !choices.some((item) => String(item.id) === subCategory)) ||
                (!record && !file) ||
                fileError
              ) {
                setError(
                  fileError ||
                    "Add a title, choose an active subcategory and select a valid file.",
                );
                return;
              }
              lock.current = true;
              setBusy(true);
              setError("");
              try {
                const fields = {
                  title: title.trim(),
                  description: description.trim(),
                  ...(!unchanged ? { sub_category: Number(subCategory) } : {}),
                  is_published: published,
                  allow_download: download,
                  ...(access.account?.is_admin ? { is_active: active } : {}),
                };
                let payload: object | FormData = fields;
                if (file) {
                  const body = new FormData();
                  Object.entries(fields).forEach(([key, value]) =>
                    body.append(key, String(value)),
                  );
                  body.append("file", file);
                  payload = body;
                }
                await saveNoteRecord("notes", payload, record?.id);
                notifySuccess(
                  record
                    ? "Note updated."
                    : published
                      ? "Note published."
                      : "Note uploaded as a draft.",
                  "note-save",
                );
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
                Retry upload options
              </button>
            )}
            {loading && (
              <p role="status" className="mb-4 text-sm text-gray-500">
                Loading upload options...
              </p>
            )}
            <fieldset
              disabled={busy || loading || !!loadError || !allowed}
              className="space-y-4"
            >
              <label className="block text-sm font-medium text-brand-navy">
                Title
                <input
                  required
                  className={input}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="e.g. Indian Polity - Fundamental Rights"
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-brand-navy">
                  Category
                  <Select
                    aria-label="Note category"
                    className="mt-1.5"
                    value={category}
                    onValueChange={(value) => {
                      setCategory(value);
                      setSubCategory("");
                    }}
                    options={[
                      { value: "", label: "Select category" },
                      ...(options?.categories.map((item) => ({
                        value: item.id,
                        label: item.name,
                      })) ?? []),
                      ...(record &&
                      !options?.categories.some(
                        (item) => item.id === record.category.id,
                      )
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
                  Subcategory
                  <Select
                    aria-label="Note subcategory"
                    className="mt-1.5"
                    value={subCategory}
                    onValueChange={setSubCategory}
                    options={[
                      { value: "", label: "Select active subcategory" },
                      ...choices.map((item) => ({
                        value: item.id,
                        label: item.name,
                      })),
                      ...(unchanged &&
                      !choices.some(
                        (item) => item.id === record?.sub_category.id,
                      )
                        ? [
                            {
                              value: record!.sub_category.id,
                              label: `${record!.sub_category.name} (current)`,
                            },
                          ]
                        : []),
                    ]}
                  />
                </label>
              </div>
              <div className="rounded-xl bg-orange-50 p-3 text-xs leading-6 text-gray-600">
                You can upload into any active notes subcategory, including one
                created by another teacher.
                {canManageNote(access.account, "sub-categories", "create") && (
                  <button
                    type="button"
                    className="ml-2 font-semibold text-brand-orange hover:underline"
                    onClick={() => setAddingGroup(true)}
                  >
                    New subcategory
                  </button>
                )}
              </div>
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
                {record ? "Replace file (optional)" : "File"}
                <input
                  type="file"
                  required={!record}
                  accept={options?.settings.allowed_extensions
                    .map((extension) => `.${extension}`)
                    .join(",")}
                  className={`${input} file:mr-3 file:rounded file:border-0 file:bg-orange-50 file:px-3 file:py-1 file:text-brand-orange`}
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                />
              </label>
              {record && (
                <p className="break-all text-xs text-gray-500">
                  Current file: {record.file_name}. Replacing it removes the old
                  file.
                </p>
              )}
              {options && (
                <p className="text-xs text-gray-500">
                  {options.settings.allowed_extensions.join(", ").toUpperCase()}{" "}
                  · Maximum {options.settings.max_file_size_mb} MB. The server
                  verifies file contents.
                </p>
              )}
              <ErrorNote message={fileError || ""} />
              <label className="flex items-center gap-2 text-sm text-gray-600">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(event) => setPublished(event.target.checked)}
                  className="accent-brand-orange"
                />
                Publish for learners
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-600">
                <input
                  type="checkbox"
                  checked={download}
                  onChange={(event) => setDownload(event.target.checked)}
                  className="accent-brand-orange"
                />
                Allow learners to download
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
                  !allowed ||
                  !title.trim() ||
                  !!fileError ||
                  (!record && !file)
                }
                className={primary}
              >
                {busy
                  ? "Uploading..."
                  : record
                    ? "Save changes"
                    : "Upload note"}
              </button>
            </div>
          </form>
        </TestModal>
      )}
      {addingGroup && (
        <ReferenceForm
          kind="sub-categories"
          onClose={() => setAddingGroup(false)}
          onSaved={() => {
            setAddingGroup(false);
            setRevision((value) => value + 1);
          }}
        />
      )}
    </>
  );
}
