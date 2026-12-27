"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Select from "@/components/ui/Select";
import {
  canManageNote,
  noteSearch,
  type NoteCategory,
  type NoteSubCategory,
} from "@/lib/notes";
import { deleteNoteRecord, getNoteChoices } from "@/services/notes.service";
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
import { notifySuccess } from "@/lib/notifications";
import TestCreator from "@/components/test-series/TestCreator";
import useNotesList from "./useNotesList";
import ReferenceForm from "./ReferenceForm";

function Groups({ kind }: { kind: "categories" | "sub-categories" }) {
  const access = usePermissions();
  const sub = kind === "sub-categories";
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [scope, setScope] = useState("");
  const [status, setStatus] = useState("");
  const [categories, setCategories] = useState<NoteCategory[]>([]);
  const [optionError, setOptionError] = useState("");
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<
    NoteCategory | NoteSubCategory | "new" | null
  >(null);
  const [deleting, setDeleting] = useState<
    NoteCategory | NoteSubCategory | null
  >(null);
  const id = access.account?.id;
  const known = Number.isSafeInteger(id) && (id ?? 0) > 0;
  const canReadCategories = access.can("note_category", "read");
  useEffect(() => {
    if (!sub || !canReadCategories) return;
    const controller = new AbortController();
    getNoteChoices("categories", controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setCategories(data);
          setOptionError("");
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setOptionError(errorText(error));
      });
    return () => controller.abort();
  }, [sub, canReadCategories, revision]);
  const list = useNotesList(
    kind,
    {
      page,
      filter:
        [
          query,
          sub && category ? `category:eq:${category}` : "",
          scope === "mine" && known ? `created_by:eq:${id}` : "",
          status ? `is_active:eq:${status}` : "",
        ]
          .filter(Boolean)
          .join(",") || undefined,
    },
    scope !== "mine" || known,
  );
  const records =
    scope === "mine"
      ? list.data.filter((item) => item.created_by?.id === id)
      : list.data;
  return (
    <>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-navy">
            Notes {sub ? "subcategories" : "categories"}
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            {sub
              ? "Group study materials within an exam or subject. Teachers manage their own groups."
              : "Categories are managed by Admin and used to organise study materials."}
          </p>
        </div>
        {canManageNote(access.account, kind, "create") && (
          <button
            className={primary}
            type="button"
            onClick={() => setEditing("new")}
          >
            New {sub ? "subcategory" : "category"}
          </button>
        )}
      </header>
      <form
        className={`${card} mb-5 flex flex-wrap gap-3`}
        onSubmit={(event) => {
          event.preventDefault();
          try {
            setQuery(noteSearch("name", search));
            setError("");
            setPage(1);
          } catch (error) {
            setError(errorText(error));
          }
        }}
      >
        <input
          aria-label="Search notes groups"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className={`${input} !mt-0 min-w-40 flex-1`}
          placeholder="Search by name"
        />
        {sub && canReadCategories && (
          <Select
            aria-label="Filter notes parent category"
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
        {sub && canManageNote(access.account, kind, "create") && (
          <Select
            aria-label="Notes group ownership"
            value={scope}
            onValueChange={(value) => {
              setScope(value);
              setPage(1);
            }}
            options={[
              { value: "", label: "All visible groups" },
              { value: "mine", label: "My groups" },
            ]}
            className="w-44"
          />
        )}
        <Select
          aria-label="Notes group status"
          value={status}
          onValueChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          options={[
            { value: "", label: "All statuses" },
            { value: "true", label: "Active" },
            { value: "false", label: "Inactive" },
          ]}
          className="w-40"
        />
        <button className={primary} type="submit">
          Search
        </button>
        <button
          className={secondary}
          type="button"
          onClick={() => {
            setSearch("");
            setQuery("");
            setScope("");
            setCategory("");
            setStatus("");
            setPage(1);
            setError("");
          }}
        >
          Reset
        </button>
      </form>
      <ErrorNote message={error || list.error || optionError} />
      {optionError && (
        <button
          className={secondary}
          type="button"
          onClick={() => setRevision((value) => value + 1)}
        >
          Retry categories
        </button>
      )}
      {list.error && (
        <button className={secondary} type="button" onClick={list.refresh}>
          Try again
        </button>
      )}
      {scope === "mine" && !known && (
        <ErrorNote message="Sign in again to load your own groups." />
      )}
      {list.loading ? (
        <p role="status" className="py-8 text-sm text-gray-500">
          Loading notes groups...
        </p>
      ) : (
        !list.error && (
          <div className="space-y-4">
            {!records.length && <p className={card}>No groups found.</p>}
            {records.map((record) => (
              <article className={card} key={record.id}>
                <div className="flex flex-wrap justify-between gap-3">
                  <div>
                    {"category" in record && (
                      <p className="mb-1 text-xs text-brand-orange">
                        {record.category.name}
                      </p>
                    )}
                    <h2 className="font-semibold text-brand-navy">
                      {record.name}
                    </h2>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-gray-500">
                      {record.description}
                    </p>
                    <p className="mt-2 text-xs text-gray-500">
                      {"note_count" in record
                        ? `${record.note_count} published notes`
                        : `${record.sub_category_count} subcategories`}{" "}
                      · Order {record.order}
                    </p>
                    {sub && (
                      <TestCreator
                        profileTab="notes"
                        creator={record.created_by}
                        className="mt-2"
                      />
                    )}
                  </div>
                  <Flag active={record.is_active}>
                    {record.is_active ? "Active" : "Inactive"}
                  </Flag>
                </div>
                <div className="mt-4 flex flex-wrap gap-3">
                  {access.can("notes", "read") && (
                    <Link
                      href={`/notes?${sub ? "sub_category" : "category"}=${record.id}`}
                      className={secondary}
                    >
                      View notes
                    </Link>
                  )}
                  {canManageNote(access.account, kind, "update", record) && (
                    <button
                      type="button"
                      className={secondary}
                      onClick={() => setEditing(record)}
                    >
                      Edit
                    </button>
                  )}
                  {canManageNote(access.account, kind, "delete", record) && (
                    <button
                      type="button"
                      className="text-sm font-semibold text-red-600"
                      onClick={() => setDeleting(record)}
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
      {!list.error && (
        <Pagination
          count={records.length}
          info={list.info}
          busy={list.loading}
          onPage={setPage}
        />
      )}
      {editing && (
        <ReferenceForm
          kind={kind}
          record={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setPage(1);
            setQuery("");
            setSearch("");
            setCategory("");
            setStatus("");
            list.refresh();
          }}
        />
      )}
      {deleting && (
        <ConfirmDelete
          title={`Delete notes ${sub ? "subcategory" : "category"}`}
          description={`Delete “${deleting.name}”? ${sub ? "Move or delete its notes first." : "Move or delete its subcategories first."}`}
          onClose={() => setDeleting(null)}
          onDelete={async () => {
            if (!canManageNote(access.account, kind, "delete", deleting))
              throw new Error(
                "You no longer have permission to delete this item.",
              );
            await deleteNoteRecord(kind, deleting.id);
            setPage(1);
            list.refresh();
            notifySuccess("Notes group deleted.", "note-group-delete");
          }}
        />
      )}
    </>
  );
}
export default function ReferenceManager({
  kind,
}: {
  kind: "categories" | "sub-categories";
}) {
  return (
    <ModuleGate
      module={kind === "categories" ? "note_category" : "notes"}
      action="read"
    >
      <Groups kind={kind} />
    </ModuleGate>
  );
}
