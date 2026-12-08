"use client";

import BackLink from "@/components/common/BackLink";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  AiOutlineBook,
  AiOutlineDelete,
  AiOutlineEdit,
  AiOutlinePlus,
  AiOutlineReload,
  AiOutlineSafetyCertificate,
  AiOutlineSearch,
} from "react-icons/ai";
import Input from "@/components/ui/Input";
import Button from "@/components/ui/Button";
import { notifySuccess } from "@/lib/notifications";
import { getRole, subscribeToRoleChanges } from "@/utils/auth";
import mentorService, {
  type ReferenceLookupType,
  type ReferenceLookupRecord,
} from "@/services/mentor.service";

type ReferenceType = ReferenceLookupType;
type ReferenceRecord = ReferenceLookupRecord;

const NAVY = "#15213D";
const ORANGE = "#E8621A";

interface Props {
  type: ReferenceType;
}

export default function AdminReferenceList({ type }: Props) {
  const [records, setRecords] = useState<ReferenceRecord[]>([]);
  const [page, setPage] = useState(1);
  const [moreRecords, setMoreRecords] = useState(false);
  const [totalRecords, setTotalRecords] = useState<number | null>(null);
  const [perPage, setPerPage] = useState(10);
  const [searchInput, setSearchInput] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [searchError, setSearchError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ReferenceRecord | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [degreeName, setDegreeName] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const isCourses = type === "courses";
  const isTeachingModes = type === "teaching-modes";
  const title = isCourses ? "Courses" : isTeachingModes ? "Teaching Modes" : "Qualifications";
  const singular = isCourses ? "course" : isTeachingModes ? "teaching mode" : "qualification";
  const recordLabel = isCourses ? "Course" : isTeachingModes ? "Teaching mode" : "Qualification";
  const role = useSyncExternalStore(subscribeToRoleChanges, getRole, () => null);
  const canAdd = role === "admin";
  const totalPages = totalRecords === null ? null : Math.max(1, Math.ceil(totalRecords / perPage));
  const firstRecord = records.length ? (page - 1) * perPage + 1 : 0;
  const lastRecord = records.length ? firstRecord + records.length - 1 : 0;
  const paginationDisabled = loading || submitting || deletingId !== null || showCreateForm || pendingDelete !== null;

  useEffect(() => {
    if (showCreateForm) nameRef.current?.focus();
  }, [showCreateForm]);

  useEffect(() => {
    if (!pendingDelete) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && deletingId === null) setPendingDelete(null);
    };

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [pendingDelete, deletingId]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadRecords() {
      setLoading(true);
      setError(null);
      try {
        const result = await mentorService.getReferencePage(type, page, controller.signal, activeSearch);
        if (controller.signal.aborted) return;
        // A deletion in another session may have removed the last page.
        const lastPage = result.totalRecords === null ? null : Math.max(1, Math.ceil(result.totalRecords / result.perPage));
        if (lastPage !== null && page > lastPage) {
          setPage(lastPage);
          return;
        }
        setRecords(result.records);
        setMoreRecords(result.moreRecords);
        setTotalRecords(result.totalRecords);
        setPerPage(result.perPage);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : `Unable to load ${title.toLowerCase()}.`);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadRecords();
    return () => {
      controller.abort();
    };
  }, [type, page, refreshKey, title, activeSearch]);

  function searchRecords(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = searchInput.trim();
    if (/[:,]/.test(query)) {
      setSearchError("Search for one name without commas or colons.");
      return;
    }
    setSearchError("");
    setSubmitError("");
    setPage(1);
    setActiveSearch(query);
    setRefreshKey((current) => current + 1);
  }

  function clearSearch() {
    setSearchInput("");
    setActiveSearch("");
    setSearchError("");
    setPage(1);
  }

  function resetForm() {
    setName("");
    setDescription("");
    setDegreeName("");
    setFieldError("");
    setSubmitError("");
    setEditingId(null);
  }

  function cancelCreate() {
    if (submitting) return;
    resetForm();
    setShowCreateForm(false);
  }

  async function submitCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;

    if (isCourses || isTeachingModes) {
      if (!name.trim()) {
        setFieldError(`Enter a ${singular} name.`);
        nameRef.current?.focus();
        return;
      }
      if (name.trim().length > 100) {
        setFieldError(`${recordLabel} name must be 100 characters or fewer.`);
        nameRef.current?.focus();
        return;
      }
      if (isCourses && !description.trim()) {
        setFieldError("Enter a course description.");
        event.currentTarget.querySelector<HTMLTextAreaElement>("#course-description")?.focus();
        return;
      }
    } else {
      if (!degreeName.trim()) {
        setFieldError("Enter a qualification name.");
        nameRef.current?.focus();
        return;
      }
      if (degreeName.trim().length > 100) {
        setFieldError("Qualification name must be 100 characters or fewer.");
        nameRef.current?.focus();
        return;
      }
    }

    inFlight.current = true;
    setSubmitting(true);
    setFieldError("");
    setSubmitError("");
    const isEditing = editingId !== null;
    try {
      if (isTeachingModes) {
        const payload = { name: name.trim() };
        if (editingId !== null) await mentorService.updateTeachingMode(editingId, payload);
        else await mentorService.createTeachingMode(payload);
      } else if (isCourses) {
        const coursePayload = {
          name: name.trim(),
          description: description.trim(),
        };
        if (editingId !== null) {
          await mentorService.updateCourse(editingId, coursePayload);
        } else {
          await mentorService.createCourse(coursePayload);
        }
      } else {
        const qualificationPayload = {
          degree_name: degreeName.trim(),
        };
        if (editingId !== null) {
          await mentorService.updateQualification(editingId, qualificationPayload);
        } else {
          await mentorService.createQualification(qualificationPayload);
        }
      }
      resetForm();
      setShowCreateForm(false);
      notifySuccess(
        `${recordLabel} ${isEditing ? "updated" : "created"} successfully.`,
        `admin-${type}-${isEditing ? "update" : "create"}`,
      );
      setRefreshKey((current) => current + 1);
    } catch (submitCreateError) {
      setSubmitError(
        submitCreateError instanceof Error
          ? submitCreateError.message
          : `Unable to create ${title.toLowerCase()}.`,
      );
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  function startEdit(record: ReferenceRecord) {
    resetForm();
    setEditingId(record.id);
    if ("name" in record) {
      setName(record.name);
      setDescription("description" in record ? record.description ?? "" : "");
    } else {
      setDegreeName(record.degree_name);
    }
    setShowCreateForm(true);
  }

  async function deleteRecord(record: ReferenceRecord) {
    setDeletingId(record.id);
    setPendingDelete(null);
    setSubmitError("");
    try {
      if (isTeachingModes) {
        await mentorService.deleteTeachingMode(record.id);
      } else if (isCourses) {
        await mentorService.deleteCourse(record.id);
      } else {
        await mentorService.deleteQualification(record.id);
      }
      notifySuccess(
        `${recordLabel} deleted successfully.`,
        `admin-${type}-delete`,
      );
      if (records.length === 1 && page > 1) setPage((current) => current - 1);
      setRefreshKey((current) => current + 1);
    } catch (deleteError) {
      setSubmitError(
        deleteError instanceof Error
          ? deleteError.message
          : `Unable to delete ${title.toLowerCase()}.`,
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <main className="bg-[#F5F7FB] text-gray-900">

      <div className="mx-auto max-w-7xl px-4 pt-3 sm:px-6 lg:px-8">
        <BackLink href="/admin/dashboard">Admin dashboard</BackLink>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold" style={{ color: ORANGE }}>ADMINISTRATION</p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl" style={{ color: NAVY }}>
              {title}
            </h1>
            <p className="mt-2 text-sm text-gray-500">
              {canAdd ? "Add and view" : "View"} {title.toLowerCase()} configured for TutorNear.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {canAdd && (
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setShowCreateForm(true);
                }}
                disabled={showCreateForm || loading || deletingId !== null}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-orange px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <AiOutlinePlus />
                Add {singular}
              </button>
            )}
            <button
              type="button"
              onClick={() => setRefreshKey((current) => current + 1)}
              disabled={loading || submitting || deletingId !== null}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 shadow-sm transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <AiOutlineReload className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>
        </div>

        {showCreateForm && canAdd && (
          <section className="mb-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-semibold text-brand-navy">
              {editingId !== null ? "Edit" : "Add"} {singular}
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              {`${editingId !== null ? "Update" : "Create"} a ${singular} that tutors can select in their profiles.`}
            </p>
            <form onSubmit={submitCreate} noValidate className="mt-5">
              <fieldset disabled={submitting} className="grid gap-4">
                {isCourses || isTeachingModes ? (
                  <>
                    <Input
                      ref={nameRef}
                      id={`${type}-name`}
                      name="name"
                      label={`${recordLabel} name`}
                      placeholder={isTeachingModes ? "e.g. Online or Home Tuition" : "e.g. Class 10 Mathematics"}
                      value={name}
                      onChange={(event) => {
                        setName(event.target.value);
                        setFieldError("");
                        setSubmitError("");
                      }}
                      error={fieldError && fieldError.toLowerCase().includes("name") ? fieldError : undefined}
                      maxLength={100}
                      required
                    />
                    {isCourses && <div className="flex flex-col gap-1.5">
                      <label htmlFor="course-description" className="text-sm font-medium text-gray-700">
                        Description
                      </label>
                      <textarea
                        id="course-description"
                        name="description"
                        value={description}
                        onChange={(event) => {
                          setDescription(event.target.value);
                          setFieldError("");
                          setSubmitError("");
                        }}
                        placeholder="Describe the course or class"
                        rows={3}
                        required
                        className="w-full rounded-lg border border-gray-200 px-4 py-2.5 text-sm text-gray-900 outline-none transition-all placeholder:text-gray-400 hover:border-gray-300 focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/20"
                      />
                    </div>}
                  </>
                ) : (
                  <Input
                    ref={nameRef}
                    id="qualification-name"
                    name="degree_name"
                    label="Qualification name"
                    placeholder="e.g. Bachelor of Science"
                    value={degreeName}
                    onChange={(event) => {
                      setDegreeName(event.target.value);
                      setFieldError("");
                      setSubmitError("");
                    }}
                    error={fieldError || undefined}
                    maxLength={100}
                    required
                  />
                )}
              </fieldset>
              {submitError && (
                <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {submitError}
                </p>
              )}
              {(isCourses || isTeachingModes) && fieldError && (
                <p role="alert" className="mt-2 text-sm text-red-600">{fieldError}</p>
              )}
              <div className="mt-5 flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={cancelCreate}
                  disabled={submitting}
                  className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-60"
                >
                  Cancel
                </button>
                <Button
                  type="submit"
                  loading={submitting}
                  loadingText={editingId !== null ? "Saving..." : "Creating..."}
                  className="w-full sm:w-auto sm:px-6"
                >
                  {editingId !== null ? "Save changes" : `Create ${singular}`}
                </Button>
              </div>
            </form>
          </section>
        )}

        <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm" aria-busy={loading}>
          <form onSubmit={searchRecords} className="border-b border-gray-100 p-5" role="search" aria-label={`Search ${title.toLowerCase()}`}>
            <fieldset disabled={submitting || deletingId !== null || showCreateForm || pendingDelete !== null} className="flex flex-col gap-3 sm:flex-row">
              <div className="min-w-0 flex-1">
                <Input
                  id={`${type}-search`}
                  type="search"
                  aria-label={`Search ${title.toLowerCase()} by name`}
                  aria-describedby={searchError ? `${type}-search-error` : undefined}
                  aria-invalid={!!searchError}
                  value={searchInput}
                  onChange={(event) => { setSearchInput(event.target.value); setSearchError(""); }}
                  placeholder={`Search ${title.toLowerCase()} by name...`}
                  icon={<AiOutlineSearch className="h-4 w-4" />}
                />
              </div>
              <button type="submit" className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-orange px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
                <AiOutlineSearch aria-hidden="true" /> Search
              </button>
              {(searchInput || activeSearch) && (
                <button type="button" onClick={clearSearch} className="rounded-lg border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50">Clear</button>
              )}
            </fieldset>
            {searchError && <p id={`${type}-search-error`} role="alert" className="mt-2 text-sm text-red-600">{searchError}</p>}
            {activeSearch && <p className="mt-3 break-words text-xs text-gray-500">Results for &ldquo;{activeSearch}&rdquo;</p>}
          </form>
          <div className="flex items-center gap-3 border-b border-gray-100 px-5 py-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
              {isCourses
                ? <AiOutlineBook className="h-5 w-5" />
                : <AiOutlineSafetyCertificate className="h-5 w-5" />}
            </span>
            <div>
              <h2 className="font-semibold" style={{ color: NAVY }}>All {title.toLowerCase()}</h2>
              <p className="text-xs text-gray-500">
                {loading ? "Loading…" : totalRecords === null ? `${records.length} on this page` : `${totalRecords} ${title.toLowerCase()}`}
              </p>
            </div>
          </div>

          {!showCreateForm && submitError && (
            <p role="alert" className="m-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {submitError}
            </p>
          )}

          {error ? (
            <div className="m-5 rounded-xl border border-red-200 bg-red-50 p-4" role="alert">
              <p className="font-semibold text-red-800">Could not load {title.toLowerCase()}</p>
              <p className="mt-1 text-sm text-red-700">{error}</p>
              <button
                type="button"
                onClick={() => setRefreshKey((current) => current + 1)}
                className="mt-3 text-sm font-semibold text-red-800 underline"
              >
                Try again
              </button>
            </div>
          ) : loading ? (
            <div className="space-y-3 p-5" aria-label={`Loading ${title.toLowerCase()}`}>
              {[1, 2, 3].map((item) => (
                <div key={item} className="h-14 animate-pulse rounded-xl bg-gray-100" />
              ))}
            </div>
          ) : records.length === 0 ? (
            <div className="px-5 py-16 text-center text-sm text-gray-500">
              <p>No {title.toLowerCase()} found{activeSearch ? ` for “${activeSearch}”` : ""}.</p>
              {activeSearch && <button type="button" onClick={clearSearch} className="mt-3 font-semibold text-brand-orange hover:underline">Clear search</button>}
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {records.map((record) => (
                <li key={record.id} className="flex items-center justify-between gap-4 px-5 py-4">
                  <div className="min-w-0">
                    <span className="block break-words font-medium text-gray-800">
                      {"name" in record ? record.name : record.degree_name}
                    </span>
                    {"description" in record && record.description && (
                      <span className="mt-1 block break-words text-xs text-gray-500">
                        {record.description}
                      </span>
                    )}
                  </div>
                  {canAdd && (
                    <div className="flex shrink-0 items-center gap-1">
                      <span className="mr-2 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-500">
                        #{record.id}
                      </span>
                      <button
                        type="button"
                        onClick={() => startEdit(record)}
                        disabled={showCreateForm || deletingId !== null || loading}
                        aria-label={`Edit ${"name" in record ? record.name : record.degree_name}`}
                        title="Edit"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <AiOutlineEdit className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(record)}
                        disabled={showCreateForm || deletingId !== null || loading}
                        aria-label={`Delete ${"name" in record ? record.name : record.degree_name}`}
                        title="Delete"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {deletingId === record.id
                          ? <AiOutlineReload className="h-4 w-4 animate-spin" />
                          : <AiOutlineDelete className="h-4 w-4" />}
                      </button>
                    </div>
                  )}
                  {!canAdd && (
                    <span className="shrink-0 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-500">
                      #{record.id}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {!error && (
            <nav aria-label={`${title} pages`} className="flex flex-col gap-3 border-t border-gray-100 px-5 py-4 text-sm sm:flex-row sm:items-center sm:justify-between">
              <p role="status" className="text-gray-500">
                {loading ? "Loading…" : `Showing ${firstRecord}–${lastRecord}${totalRecords === null ? "" : ` of ${totalRecords}`} entries`}
              </p>
              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <button
                  type="button"
                  disabled={paginationDisabled || page <= 1}
                  onClick={() => { setSubmitError(""); setPage((current) => current - 1); }}
                  className="rounded-lg border border-gray-200 bg-white px-3 py-2 font-medium text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                >Previous</button>
                <span className="whitespace-nowrap text-gray-600">Page {page}{totalPages !== null && ` of ${totalPages}`}</span>
                <button
                  type="button"
                  disabled={paginationDisabled || (totalPages === null ? !moreRecords : page >= totalPages)}
                  onClick={() => { setSubmitError(""); setPage((current) => current + 1); }}
                  className="rounded-lg border border-gray-200 bg-white px-3 py-2 font-medium text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                >Next</button>
              </div>
            </nav>
          )}
        </section>
      </div>
      {pendingDelete && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#15213D]/50 px-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && deletingId === null) setPendingDelete(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-reference-dialog-title"
            aria-describedby="delete-reference-dialog-description"
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
              <AiOutlineDelete className="h-6 w-6" />
            </div>
            <h2
              id="delete-reference-dialog-title"
              className="mt-4 text-center text-lg font-bold text-brand-navy"
            >
              Delete {singular}?
            </h2>
            <p
              id="delete-reference-dialog-description"
              className="mt-2 text-center text-sm text-gray-500"
            >
              Are you sure you want to delete &ldquo;{
                "name" in pendingDelete ? pendingDelete.name : pendingDelete.degree_name
              }&rdquo;? This action cannot be undone.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <button
                type="button"
                autoFocus
                onClick={() => setPendingDelete(null)}
                disabled={deletingId !== null}
                className="rounded-lg border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void deleteRecord(pendingDelete)}
                disabled={deletingId !== null}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deletingId !== null && <AiOutlineReload className="h-4 w-4 animate-spin" />}
                {deletingId !== null ? "Deleting..." : "Yes, delete"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
