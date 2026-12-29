"use client";

import { useRef, useState } from "react";
import Select from "@/components/ui/Select";
import BackLink from "@/components/common/BackLink";
import type { TestCategory } from "@/lib/test-series";
import {
  deleteTestRecord,
  saveTestRecord,
  testFilter,
} from "@/services/test-series.service";
import { notifySuccess } from "@/lib/notifications";
import { ModuleGate, usePermissions } from "./PermissionsProvider";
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
  TestModal,
  useTestList,
} from "./TestUI";

function CategoryForm({
  record,
  onClose,
  onSaved,
}: {
  record?: TestCategory;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(record?.name ?? "");
  const [description, setDescription] = useState(record?.description ?? "");
  const [active, setActive] = useState(record?.is_active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const access = usePermissions();
  return (
    <TestModal
      title={record ? "Edit category" : "New category"}
      busy={busy}
      onClose={onClose}
    >
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (lock.current) return;
          if (!access.can("test_category", record ? "update" : "create")) {
            setError("You no longer have permission to save categories.");
            return;
          }
          lock.current = true;
          setBusy(true);
          setError("");
          try {
            await saveTestRecord(
              "categories",
              {
                name: name.trim(),
                description: description.trim(),
                is_active: active,
              },
              record?.id,
            );
            notifySuccess("Category saved.", "category-save");
            onSaved();
          } catch (error) {
            setError(errorText(error));
          } finally {
            lock.current = false;
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy} className="space-y-4">
          <label className="block text-sm font-medium text-brand-navy">
            Category name
            <input
              required
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={input}
              placeholder="e.g. SSC"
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
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <input
              type="checkbox"
              checked={active}
              onChange={(event) => setActive(event.target.checked)}
              className="accent-brand-orange"
            />
            Active
          </label>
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
            disabled={busy || !name.trim()}
            className={primary}
          >
            {busy ? "Saving…" : "Save category"}
          </button>
        </div>
      </form>
    </TestModal>
  );
}

function Categories() {
  const access = usePermissions();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [searchError, setSearchError] = useState("");
  const [editing, setEditing] = useState<TestCategory | "new" | null>(null);
  const [deleting, setDeleting] = useState<TestCategory | null>(null);
  const list = useTestList(
    "categories",
    {
      page,
      sort: "name,id",
      filter:
        [query, status ? `is_active:eq:${status}` : ""]
          .filter(Boolean)
          .join(",") || undefined,
    },
    access.can("test_category", "read"),
  );
  function saved() {
    setEditing(null);
    setPage(1);
    list.refresh();
  }
  return (
    <>
      <div className="my-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-500">
          Organise tests by exam or subject.
        </p>
        {access.can("test_category", "create") && (
          <button
            type="button"
            onClick={() => setEditing("new")}
            className={primary}
          >
            New category
          </button>
        )}
      </div>
      {access.can("test_category", "read") ? (
        <>
          <form
            className={`${card} mb-5 flex flex-wrap gap-3`}
            onSubmit={(event) => {
              event.preventDefault();
              try {
                setQuery(testFilter("name", search));
                setSearchError("");
                setPage(1);
              } catch (error) {
                setSearchError(errorText(error));
              }
            }}
          >
            <input
              aria-label="Search categories"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search categories by name"
              className={`${input} !mt-0 min-w-40 flex-1`}
            />
            <Select
              aria-label="Category activity"
              value={status}
              onValueChange={(value) => {
                setStatus(value);
                setPage(1);
              }}
              options={[
                { value: "", label: "All categories" },
                { value: "true", label: "Active" },
                { value: "false", label: "Inactive" },
              ]}
              className="w-44"
            />
            <button type="submit" className={primary}>
              Search
            </button>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setQuery("");
                setStatus("");
                setSearchError("");
                setPage(1);
                list.refresh();
              }}
              className={secondary}
            >
              Reset
            </button>
          </form>
          <ErrorNote message={searchError || list.error} />
          {list.error && (
            <button type="button" onClick={list.refresh} className={secondary}>
              Try again
            </button>
          )}
          {list.loading ? (
            <p role="status" className="py-8 text-sm text-gray-500">
              Loading categories…
            </p>
          ) : (
            !list.error && (
              <div className="space-y-4">
                {list.data.length === 0 ? (
                  <p className={card}>No categories found.</p>
                ) : (
                  list.data.map((record) => (
                    <article key={record.id} className={card}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h2 className="font-semibold text-brand-navy">
                            {record.name}
                          </h2>
                          <p className="mt-2 whitespace-pre-wrap text-sm text-gray-500">
                            {record.description || "No description"}
                          </p>
                        </div>
                        <Flag active={record.is_active}>
                          {record.is_active ? "Active" : "Inactive"}
                        </Flag>
                      </div>
                      <div className="mt-4 flex gap-3">
                        {access.can("test_category", "update") && (
                          <button
                            type="button"
                            onClick={() => setEditing(record)}
                            className={secondary}
                          >
                            Edit
                          </button>
                        )}
                        {access.can("test_category", "delete") && (
                          <button
                            type="button"
                            onClick={() => setDeleting(record)}
                            className="px-3 text-sm font-semibold text-red-600"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </article>
                  ))
                )}
              </div>
            )
          )}
          {!list.error && (
            <Pagination count={list.data.length} info={list.info} busy={list.loading} onPage={setPage} />
          )}
        </>
      ) : (
        <p className={card}>
          Category browsing is not enabled for your account.
        </p>
      )}
      {editing && (
        <CategoryForm
          record={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={saved}
        />
      )}
      {deleting && (
        <ConfirmDelete
          title="Delete category"
          description={`Delete “${deleting.name}”? Move or delete its subcategories first. Categories containing subcategories cannot be deleted.`}
          onClose={() => setDeleting(null)}
          onDelete={async () => {
            if (!access.can("test_category", "delete"))
              throw new Error(
                "You no longer have permission to delete categories.",
              );
            await deleteTestRecord("categories", deleting.id);
            setPage(1);
            list.refresh();
            notifySuccess("Category deleted.", "category-delete");
          }}
        />
      )}
    </>
  );
}

export default function CategoryManager({
  backHref = "/admin/dashboard",
}: {
  backHref?: string;
}) {
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <BackLink href={backHref}>Dashboard</BackLink>
      <h1 className="mt-5 text-2xl font-bold text-brand-navy">
        Test Categories
      </h1>
      <ModuleGate module="test_category">
        <Categories />
      </ModuleGate>
    </main>
  );
}
