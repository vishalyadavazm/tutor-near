"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Select from "@/components/ui/Select";
import { FiFileText } from "react-icons/fi";
import {
  canManageNote,
  noteSearch,
  noteSize,
  type NoteCategory,
  type NoteSubCategory,
  type StudyNote,
} from "@/lib/notes";
import { getNoteChoices, deleteNoteRecord } from "@/services/notes.service";
import {
  ModuleGate,
  usePermissions,
} from "@/components/test-series/PermissionsProvider";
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
} from "@/components/test-series/TestUI";
import TestCreator from "@/components/test-series/TestCreator";
import { notifySuccess } from "@/lib/notifications";
import useNotesList from "./useNotesList";
import NoteForm from "./NoteForm";

function Catalog({
  mineOnly = false,
  creatorId,
  creatorName,
  initialCategory = "",
  initialSubCategory = "",
}: {
  mineOnly?: boolean;
  creatorId?: number;
  creatorName?: string;
  initialCategory?: string;
  initialSubCategory?: string;
}) {
  const access = usePermissions();
  const ownerId = creatorId ?? (mineOnly ? access.account?.id : undefined);
  const scoped = mineOnly || creatorId !== undefined;
  const known = Number.isSafeInteger(ownerId) && (ownerId ?? 0) > 0;
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(initialCategory);
  const [subCategory, setSubCategory] = useState(initialSubCategory);
  const [publication, setPublication] = useState("");
  const [error, setError] = useState("");
  const [options, setOptions] = useState<{
    categories: NoteCategory[];
    children: NoteSubCategory[];
  } | null>(null);
  const [optionError, setOptionError] = useState("");
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState<StudyNote | "new" | null>(null);
  const [deleting, setDeleting] = useState<StudyNote | null>(null);
  const canReadCategories = access.can("note_category", "read");
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      canReadCategories
        ? getNoteChoices("categories", controller.signal)
        : Promise.resolve([]),
      getNoteChoices("sub-categories", controller.signal),
    ])
      .then(([categories, children]) => {
        if (!controller.signal.aborted) {
          setOptions({ categories, children });
          setOptionError("");
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setOptionError(errorText(error));
      });
    return () => controller.abort();
  }, [canReadCategories, revision]);
  const list = useNotesList(
    "notes",
    {
      page,
      filter:
        [
          scoped && known ? `created_by:eq:${ownerId}` : "",
          creatorId !== undefined
            ? "is_published:eq:true,is_active:eq:true"
            : "",
          query,
          category ? `category:eq:${category}` : "",
          subCategory ? `sub_category:eq:${subCategory}` : "",
          creatorId === undefined && publication
            ? `is_published:eq:${publication}`
            : "",
        ]
          .filter(Boolean)
          .join(",") || undefined,
    },
    !scoped || known,
  );
  const records = list.data.filter(
    (item) =>
      (!scoped || item.created_by?.id === ownerId) &&
      (creatorId === undefined || (item.is_published && item.is_active)),
  );
  const categories = options?.categories.length
    ? options.categories
    : [
        ...new Map(
          options?.children.map((item) => [item.category.id, item.category]) ??
            [],
        ).values(),
      ];
  return (
    <section
      aria-label={
        creatorId !== undefined ? "Notes by this teacher" : "Study notes"
      }
      className={creatorId !== undefined ? card : ""}
    >
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          {creatorId !== undefined ? (
            <h2 className="text-lg font-semibold text-brand-navy">
              Study notes
            </h2>
          ) : (
            <h1 className="text-2xl font-bold text-brand-navy">
              {mineOnly ? "My notes" : "Study notes"}
            </h1>
          )}
          <p className="mt-2 text-sm text-gray-500">
            {creatorId !== undefined
              ? `Published study materials by ${creatorName || "this teacher"}.`
              : mineOnly
                ? "Manage your uploads, drafts and published study materials."
                : "Read study materials shared by teachers. Download where available."}
          </p>
        </div>
        {creatorId === undefined &&
          canManageNote(access.account, "notes", "create") && (
            <button
              type="button"
              className={primary}
              onClick={() => setEditing("new")}
            >
              Upload note
            </button>
          )}
      </header>
      <form
        className={`${creatorId !== undefined ? "rounded-xl bg-slate-50 p-3" : card} mb-5 flex flex-wrap gap-3`}
        onSubmit={(event) => {
          event.preventDefault();
          try {
            setQuery(noteSearch("title", search));
            setError("");
            setPage(1);
          } catch (error) {
            setError(errorText(error));
          }
        }}
      >
        <input
          type="search"
          aria-label="Search notes"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className={`${input} !mt-0 min-w-40 flex-1`}
          placeholder="Search notes by title"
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
            setSubCategory("");
            setPublication("");
            setPage(1);
            setError("");
          }}
        >
          Reset
        </button>
        <div className="grid basis-full gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Select
            aria-label="Filter notes category"
            disabled={!options}
            value={category}
            onValueChange={(value) => {
              setCategory(value);
              setSubCategory("");
              setPage(1);
            }}
            options={[
              { value: "", label: "All categories" },
              ...categories.map((item) => ({
                value: item.id,
                label: item.name,
              })),
            ]}
          />
          <Select
            aria-label="Filter notes subcategory"
            disabled={!options}
            value={subCategory}
            onValueChange={(value) => {
              setSubCategory(value);
              setPage(1);
            }}
            options={[
              { value: "", label: "All subcategories" },
              ...(options?.children
                .filter(
                  (item) => !category || String(item.category.id) === category,
                )
                .map((item) => ({
                  value: item.id,
                  label: `${item.name} · ${item.category.name}`,
                })) ?? []),
            ]}
          />
          {creatorId === undefined &&
            canManageNote(access.account, "notes", "create") && (
              <Select
                aria-label="Notes publication status"
                value={publication}
                onValueChange={(value) => {
                  setPublication(value);
                  setPage(1);
                }}
                options={[
                  { value: "", label: "All visible notes" },
                  { value: "false", label: "Drafts" },
                  { value: "true", label: "Published" },
                ]}
              />
            )}
        </div>
      </form>
      <ErrorNote message={error || list.error || optionError} />
      {optionError && (
        <button
          type="button"
          className={secondary}
          onClick={() => setRevision((value) => value + 1)}
        >
          Retry filter options
        </button>
      )}
      {list.error && (
        <button type="button" className={secondary} onClick={list.refresh}>
          Try again
        </button>
      )}
      {scoped && !known && (
        <ErrorNote message="Sign in again to load notes for this account." />
      )}
      {list.loading ? (
        <p role="status" className="py-8 text-sm text-gray-500">
          Loading notes...
        </p>
      ) : (
        !list.error && (
          <div className="grid gap-4 md:grid-cols-2">
            {!records.length && (
              <p className="py-8 text-sm text-gray-500">No notes found.</p>
            )}
            {records.map((note) => (
              <article
                key={note.id}
                className="flex min-w-0 flex-col rounded-xl border border-gray-200 bg-white p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <FiFileText
                    aria-hidden="true"
                    className="h-8 w-8 rounded-lg bg-orange-50 p-1.5 text-brand-orange"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {!note.is_published && <Flag>Draft</Flag>}
                    {!note.is_active && <Flag>Inactive</Flag>}
                    <Flag active={note.can_download}>
                      {note.can_download ? "Download available" : "View only"}
                    </Flag>
                  </div>
                </div>
                <p className="mt-3 text-xs text-brand-orange">
                  {note.category.name} / {note.sub_category.name}
                </p>
                <h3 className="mt-2 text-base font-semibold text-brand-navy">
                  <Link
                    href={`/notes/${note.id}`}
                    className="hover:text-brand-orange"
                  >
                    {note.title}
                  </Link>
                </h3>
                {creatorId === undefined && (
                  <TestCreator
                    profileTab="notes"
                    creator={note.created_by}
                    className="mt-2"
                  />
                )}
                <p className="mt-2 line-clamp-2 text-sm leading-6 text-gray-500">
                  {note.description}
                </p>
                <p className="my-3 text-xs text-gray-400">
                  {note.file_type ||
                    note.file_name.split(".").pop()?.toUpperCase()}{" "}
                  · {noteSize(note.file_size)}
                </p>
                <div className="mt-auto flex flex-wrap gap-2 border-t border-gray-100 pt-3">
                  <Link href={`/notes/${note.id}`} className={primary}>
                    Read note
                  </Link>
                  {canManageNote(access.account, "notes", "update", note) && (
                    <button
                      type="button"
                      className={secondary}
                      onClick={() => setEditing(note)}
                    >
                      Edit
                    </button>
                  )}
                  {canManageNote(access.account, "notes", "delete", note) && (
                    <button
                      type="button"
                      className="px-2 text-sm font-semibold text-red-600"
                      onClick={() => setDeleting(note)}
                    >
                      Delete
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )
      )}
      {!list.error && (!scoped || known) && (
        <Pagination
          count={records.length}
          info={list.info}
          busy={list.loading}
          onPage={setPage}
        />
      )}
      {editing && (
        <NoteForm
          record={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setSearch("");
            setQuery("");
            setCategory("");
            setSubCategory("");
            setPublication("");
            setPage(1);
            list.refresh();
          }}
        />
      )}
      {deleting && (
        <ConfirmDelete
          title="Delete note"
          description={`Delete “${deleting.title}”? Its uploaded file will also be removed.`}
          onClose={() => setDeleting(null)}
          onDelete={async () => {
            if (!canManageNote(access.account, "notes", "delete", deleting))
              throw new Error(
                "You no longer have permission to delete this note.",
              );
            await deleteNoteRecord("notes", deleting.id);
            setPage(1);
            list.refresh();
            notifySuccess("Note deleted.", "note-delete");
          }}
        />
      )}
    </section>
  );
}
export default function NotesCatalog(props: {
  mineOnly?: boolean;
  creatorId?: number;
  creatorName?: string;
  initialCategory?: string;
  initialSubCategory?: string;
}) {
  return (
    <ModuleGate module="notes" action="read">
      <Catalog
        key={`${props.mineOnly}:${props.creatorId}:${props.initialCategory}:${props.initialSubCategory}`}
        {...props}
      />
    </ModuleGate>
  );
}
