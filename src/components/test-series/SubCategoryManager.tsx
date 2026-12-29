"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Select from "@/components/ui/Select";
import {
  canManageSubCategory,
  type TestCategory,
  type TestSubCategory,
} from "@/lib/test-series";
import {
  deleteTestRecord,
  getActiveTestCategories,
  testFilter,
} from "@/services/test-series.service";
import { notifySuccess } from "@/lib/notifications";
import { ModuleGate, usePermissions } from "./PermissionsProvider";
import SubCategoryForm from "./SubCategoryForm";
import TestCreator from "./TestCreator";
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
  useTestList,
} from "./TestUI";

function SubCategories({ basePath }: { basePath: string }) {
  const access = usePermissions();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [scope, setScope] = useState(access.account?.is_admin ? "all" : "mine");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [categories, setCategories] = useState<TestCategory[]>([]);
  const [categoryError, setCategoryError] = useState("");
  const [categoryRevision, setCategoryRevision] = useState(0);
  const [editing, setEditing] = useState<TestSubCategory | "new" | null>(null);
  const [deleting, setDeleting] = useState<TestSubCategory | null>(null);
  const ownerId = access.account?.id;
  const known = Number.isSafeInteger(ownerId) && (ownerId ?? 0) > 0;
  const readable = access.can("test_sub_category", "read");
  const readCategories = access.can("test_category", "read");
  useEffect(() => {
    if (!readCategories || !readable) return;
    const controller = new AbortController();
    getActiveTestCategories(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setCategories(data);
          setCategoryError("");
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setCategoryError(errorText(error));
      });
    return () => controller.abort();
  }, [readCategories, readable, categoryRevision]);
  const list = useTestList(
    "sub-categories",
    {
      page,
      per_page: 10,
      sort: "order,name,id",
      filter:
        [
          query,
          category ? `category:eq:${category}` : "",
          scope === "mine" && known ? `created_by:eq:${ownerId}` : "",
          status ? `is_active:eq:${status}` : "",
        ]
          .filter(Boolean)
          .join(",") || undefined,
    },
    readable && (scope !== "mine" || known),
  );
  const records =
    scope === "mine"
      ? list.data.filter((item) => item.created_by?.id === ownerId)
      : list.data;
  return (
    <>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-navy">
            Test subcategories
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            Organise tests within a category, such as SSC Pre 2027. Teachers
            manage their own subcategories.
          </p>
        </div>
        {access.can("test_sub_category", "create") && (
          <button
            type="button"
            className={primary}
            onClick={() => setEditing("new")}
          >
            New subcategory
          </button>
        )}
      </header>
      {readable && (
        <>
          <form
            className={`${card} mb-5 flex flex-wrap gap-3`}
            onSubmit={(event) => {
              event.preventDefault();
              try {
                setQuery(testFilter("name", search));
                setPage(1);
                setError("");
              } catch (error) {
                setError(errorText(error));
              }
            }}
          >
            <input
              aria-label="Search subcategories"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className={`${input} !mt-0 min-w-40 flex-1`}
              placeholder="Search subcategories by name"
            />
            <Select
              aria-label="Subcategory ownership"
              value={scope}
              onValueChange={(value) => {
                setScope(value);
                setPage(1);
              }}
              options={[
                { value: "mine", label: "My subcategories" },
                { value: "all", label: "All visible subcategories" },
              ]}
              className="w-56"
            />
            {readCategories && (
              <Select
                aria-label="Subcategory category filter"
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
            <Select
              aria-label="Subcategory status"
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
              type="button"
              className={secondary}
              onClick={() => {
                setSearch("");
                setQuery("");
                setStatus("");
                setCategory("");
                setPage(1);
                setError("");
              }}
            >
              Reset
            </button>
          </form>
          {scope === "mine" && !known && (
            <ErrorNote message="Sign in again to load your own subcategories." />
          )}
          <ErrorNote message={error || list.error || categoryError} />
          {categoryError && (
            <button
              type="button"
              onClick={() => setCategoryRevision((value) => value + 1)}
              className="text-xs font-semibold text-brand-orange"
            >
              Retry categories
            </button>
          )}
          {list.error && (
            <button className={secondary} type="button" onClick={list.refresh}>
              Try again
            </button>
          )}
          {list.loading ? (
            <p role="status" className="py-6 text-sm text-gray-500">
              Loading subcategories...
            </p>
          ) : (
            !list.error && (
              <div className="space-y-4">
                {!records.length && (
                  <p className={card}>No subcategories found.</p>
                )}
                {records.map((record) => (
                  <article key={record.id} className={card}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-brand-orange">
                          {record.category.name}
                        </p>
                        <h2 className="mt-1 font-semibold text-brand-navy">
                          {record.name}
                        </h2>
                        <TestCreator
                          creator={record.created_by}
                          className="mt-2"
                        />
                        <p className="mt-2 whitespace-pre-wrap text-sm text-gray-500">
                          {record.description}
                        </p>
                        <p className="mt-2 text-xs text-gray-500">
                          {record.test_count} published active tests · Order{" "}
                          {record.order}
                        </p>
                      </div>
                      <Flag active={record.is_active}>
                        {record.is_active ? "Active" : "Inactive"}
                      </Flag>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-3">
                      {access.can("test_series", "read") && (
                        <Link
                          href={`${basePath}?sub_category=${record.id}`}
                          className={secondary}
                        >
                          View tests
                        </Link>
                      )}
                      {canManageSubCategory(
                        access.account,
                        record,
                        "update",
                      ) && (
                        <button
                          type="button"
                          className={secondary}
                          onClick={() => setEditing(record)}
                        >
                          Edit
                        </button>
                      )}
                      {canManageSubCategory(
                        access.account,
                        record,
                        "delete",
                      ) && (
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
          {!list.error && (scope !== "mine" || known) && (
            <Pagination
              count={records.length}
              info={list.info}
              busy={list.loading}
              onPage={setPage}
            />
          )}
        </>
      )}
      {!readable && (
        <p className={card}>
          Subcategory browsing is not enabled for your account.
        </p>
      )}
      {editing && (
        <SubCategoryForm
          record={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setPage(1);
            setQuery("");
            setSearch("");
            setStatus("");
            setCategory("");
            list.refresh();
          }}
        />
      )}
      {deleting && (
        <ConfirmDelete
          title="Delete subcategory"
          description={`Delete “${deleting.name}”? Move or delete its tests first. Subcategories containing tests cannot be deleted.`}
          onClose={() => setDeleting(null)}
          onDelete={async () => {
            if (!canManageSubCategory(access.account, deleting, "delete"))
              throw new Error(
                "You no longer have permission to delete this subcategory.",
              );
            await deleteTestRecord("sub-categories", deleting.id);
            setPage(1);
            list.refresh();
            notifySuccess("Subcategory deleted.", "test-subcategory-delete");
          }}
        />
      )}
    </>
  );
}

export default function SubCategoryManager({
  basePath = "/test-series",
}: {
  basePath?: string;
}) {
  return (
    <ModuleGate module="test_sub_category">
      <SubCategories basePath={basePath} />
    </ModuleGate>
  );
}
