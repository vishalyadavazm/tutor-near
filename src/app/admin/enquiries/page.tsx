"use client";

import Select from "@/components/ui/Select";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import EnquiryStatusBadge from "@/components/admin/EnquiryStatusBadge";
import EnquiryMentorDetails from "@/components/admin/EnquiryMentorDetails";
import BackLink from "@/components/common/BackLink";
import {
  AiOutlineClockCircle,
  AiOutlineInbox,
  AiOutlineLeft,
  AiOutlinePhone,
  AiOutlineReload,
  AiOutlineRight,
  AiOutlineSearch,
  AiOutlineUser,
} from "react-icons/ai";
import enquiryService, { EnquiryRecord, EnquiryStatus } from "@/services/enquiry.service";
import staffService, { StaffRecord } from "@/services/staff.service";
import { getRole, subscribeToRoleChanges } from "@/utils/auth";
import { notifySuccess } from "@/lib/notifications";

const NAVY = "#15213D";
const ORANGE = "#E8621A";

function formatCreatedAt(value?: string): string {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export default function AdminEnquiriesPage() {
  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>([]);
  const [page, setPage] = useState(1);
  const [moreRecords, setMoreRecords] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [sortOrder, setSortOrder] = useState<"recent" | "oldest">("recent");
  const [searchField, setSearchField] = useState<"name" | "mentor.name" | "assigned_to.name">("name");
  const [searchInput, setSearchInput] = useState("");
  const [activeSearch, setActiveSearch] = useState<{
    field: "name" | "mentor.name" | "assigned_to.name";
    query: string;
  } | null>(null);
  const role = useSyncExternalStore(subscribeToRoleChanges, getRole, () => null);
  const [staff, setStaff] = useState<StaffRecord[]>([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [assignmentStaffIds, setAssignmentStaffIds] = useState<Record<string, string>>({});
  const [assignmentReasons, setAssignmentReasons] = useState<Record<string, string>>({});
  const [assignmentErrors, setAssignmentErrors] = useState<Record<string, string>>({});
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<EnquiryStatus[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [statusError, setStatusError] = useState("");
  const [searchError, setSearchError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function loadStatuses() {
      setStatusError("");
      try {
        const result = await enquiryService.getActiveStatuses(controller.signal);
        if (!controller.signal.aborted) setStatuses(result);
      } catch (error) {
        if (!controller.signal.aborted) setStatusError(error instanceof Error ? error.message : "Unable to load statuses.");
      }
    }
    void loadStatuses();
    return () => controller.abort();
  }, [refreshKey]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadEnquiries() {
      setLoading(true);
      setError(null);
      try {
        const sort = sortOrder === "recent" ? "-created_t,id" : "created_t,id";
        const filter = [
          activeSearch ? `${activeSearch.field}:contains:${activeSearch.query}` : "",
          statusFilter ? `status:eq:${statusFilter}` : "",
        ].filter(Boolean).join(",") || undefined;
        const result = await enquiryService.getAll(page, 10, sort, filter, controller.signal);
        if (controller.signal.aborted) return;
        setEnquiries(result.enquiries);
        setPage(result.page);
        setMoreRecords(result.moreRecords);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load enquiries.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadEnquiries();
    return () => {
      controller.abort();
    };
  }, [activeSearch, page, refreshKey, sortOrder, statusFilter]);

  useEffect(() => {
    if (role !== "admin") return;
    let cancelled = false;

    async function loadStaff() {
      setStaffLoading(true);
      setStaffError(null);
      try {
        const activeStaff = await staffService.getActive();
        if (!cancelled) setStaff(activeStaff);
      } catch (loadError) {
        if (!cancelled) {
          setStaffError(loadError instanceof Error ? loadError.message : "Unable to load staff.");
        }
      } finally {
        if (!cancelled) setStaffLoading(false);
      }
    }

    void loadStaff();
    return () => {
      cancelled = true;
    };
  }, [role, refreshKey]);

  function changePage(nextPage: number) {
    setPage(nextPage);
  }

  async function assignEnquiry(enquiry: EnquiryRecord) {
    const key = String(enquiry.id);
    const staffId = assignmentStaffIds[key];
    if (!staffId) {
      setAssignmentErrors((current) => ({
        ...current,
        [key]: "Select an active staff member.",
      }));
      return;
    }

    setAssigningId(key);
    setAssignmentErrors((current) => ({ ...current, [key]: "" }));
    try {
      await enquiryService.assign(enquiry.id, staffId, assignmentReasons[key]);
      notifySuccess("Enquiry assigned successfully.", `enquiry-assigned-${key}`);
      setRefreshKey((current) => current + 1);
    } catch (assignError) {
      setAssignmentErrors((current) => ({
        ...current,
        [key]: assignError instanceof Error ? assignError.message : "Unable to assign this enquiry.",
      }));
    } finally {
      setAssigningId(null);
    }
  }

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = searchInput.trim();
    if (/[:,]/.test(query)) { setSearchError("Search for one value without commas or colons."); return; }
    setSearchError("");
    setPage(1);
    setActiveSearch(query ? { field: searchField, query } : null);
  }

  function clearSearch() {
    setSearchInput("");
    setSearchError("");
    setActiveSearch(null);
    setPage(1);
  }

  return (
    <main className="bg-[#F5F7FB] text-gray-900">

      <div className="mx-auto max-w-7xl px-4 pt-3 sm:px-6 lg:px-8">
        <BackLink href="/admin/dashboard">Admin dashboard</BackLink>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl" style={{ color: NAVY }}>
              Enquiries
            </h1>
            <p className="mt-2 text-sm text-gray-500">
              View enquiries submitted by students and other visitors.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/admin/enquiries/new" className="rounded-lg bg-brand-orange px-4 py-2.5 text-sm font-semibold text-white">New enquiry</Link>
            <Link href="/admin/enquiry-statuses" className="text-sm font-semibold text-brand-orange hover:underline">Manage statuses</Link>
            <label className="flex items-center gap-2 text-sm text-gray-600">
              Sort by:
              <Select
                aria-label="Sort enquiries"
                value={sortOrder}
                onValueChange={(value) => { setSortOrder(value as "recent" | "oldest"); setPage(1); }}
                options={[{ value: "recent", label: "Most Recent" }, { value: "oldest", label: "Oldest" }]}
              />
            </label>
            <button
              type="button"
              onClick={() => setRefreshKey((current) => current + 1)}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 shadow-sm transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <AiOutlineReload className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>
        </div>

        <section className="space-y-5">
          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="border-b border-gray-100 px-5 py-4">
            <Select aria-label="Filter enquiries by status" value={statusFilter} onValueChange={(value) => { setStatusFilter(value); setPage(1); }} options={[{ value: "", label: "All statuses" }, ...statuses.map((status) => ({ value: status.id, label: status.name }))]} className="max-w-xs" />
            {statusError && <p role="alert" className="mt-2 text-sm text-red-600">{statusError} Use Refresh to retry.</p>}
            {searchError && <p role="alert" className="mt-2 text-sm text-red-600">{searchError}</p>}
          </div>
          <form
            onSubmit={submitSearch}
            className="flex flex-col gap-3 border-b border-gray-100 p-5 sm:flex-row"
          >
            <label className="sr-only" htmlFor="enquiry-search-field">Search field</label>
            <Select
              id="enquiry-search-field"
              aria-label="Search field"
              value={searchField}
              onValueChange={(value) => setSearchField(value as "name" | "mentor.name" | "assigned_to.name")}
              options={[
                { value: "name", label: "Enquirer name" },
                { value: "mentor.name", label: "Mentor name" },
                { value: "assigned_to.name", label: "Assigned name" },
              ]}
              className="sm:w-48 sm:shrink-0"
            />
            <label className="sr-only" htmlFor="enquiry-search">Search enquiries</label>
            <input
              id="enquiry-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder={`Search by ${
                searchField === "name"
                  ? "enquirer"
                  : searchField === "mentor.name"
                    ? "mentor"
                    : "assigned"
              } name`}
              className="min-w-0 flex-1 rounded-lg border border-gray-200 px-3 py-2.5 text-sm outline-none placeholder:text-gray-400 focus:border-orange-300"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              style={{ background: ORANGE }}
            >
              <AiOutlineSearch />
              Search
            </button>
            {activeSearch && (
              <button
                type="button"
                onClick={clearSearch}
                className="rounded-lg border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-50"
              >
                Clear
              </button>
            )}
          </form>
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                <AiOutlineInbox className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-semibold" style={{ color: NAVY }}>All enquiries</h2>
                <p className="text-xs text-gray-500">Page {page}</p>
              </div>
            </div>
            <span className="text-sm text-gray-500">
              {loading ? "Loading…" : `${enquiries.length} on this page`}
            </span>
          </div>
          </div>

          {error ? (
            <div className="m-5 rounded-xl border border-red-200 bg-red-50 p-4" role="alert">
              <p className="font-semibold text-red-800">Could not load enquiries</p>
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
            <div className="space-y-3 p-5" aria-label="Loading enquiries">
              {[1, 2, 3].map((item) => (
                <div key={item} className="h-24 animate-pulse rounded-xl bg-gray-100" />
              ))}
            </div>
          ) : enquiries.length === 0 ? (
            <div className="px-5 py-16 text-center">
              <AiOutlineInbox className="mx-auto h-10 w-10 text-gray-300" />
              <h3 className="mt-3 font-semibold text-gray-800">No enquiries found</h3>
              <p className="mt-1 text-sm text-gray-500">New enquiries will appear here.</p>
            </div>
          ) : (
            <div className="space-y-5">
              {enquiries.map((enquiry) => (
                <article key={enquiry.id} aria-labelledby={`enquiry-${enquiry.id}-heading`} className="overflow-hidden rounded-2xl border border-gray-200 bg-white px-5 py-5 shadow-sm transition-colors hover:border-brand-orange/30 sm:px-6">
                  <div className="-mx-5 -mt-5 mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-brand-orange/10 bg-brand-orange/5 px-5 py-3 sm:-mx-6 sm:px-6">
                    <p className="rounded-lg border border-brand-orange/15 bg-white px-2.5 py-1 text-xs font-semibold text-brand-navy">Enquiry #{enquiry.id}</p>
                    <p className="inline-flex items-center gap-1.5 text-xs text-gray-500"><AiOutlineClockCircle />{formatCreatedAt(enquiry.created_t ?? enquiry.created_at)}</p>
                  </div>
                  <div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 id={`enquiry-${enquiry.id}-heading`} className="text-base font-semibold text-brand-navy">{enquiry.name}</h3>
                        <EnquiryStatusBadge status={enquiry.status} />
                        {enquiry.is_transferred && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">Transferred</span>}
                        <span className="rounded-full bg-brand-lavender px-2.5 py-1 text-xs font-medium capitalize text-brand-navy">
                          {enquiry.enquirer_type}
                        </span>
                        {enquiry.mentor?.name && (
                          <span className="rounded-full bg-brand-orange/5 px-2.5 py-1 text-xs font-medium text-brand-orange">
                            Mentor: {enquiry.mentor.name}
                          </span>
                        )}
                      </div>
                      {enquiry.is_transferred ? <p className="mt-2 text-xs text-gray-500">Read-only · Contact details hidden after transfer.</p> : enquiry.phone ? <a
                        href={`tel:${enquiry.phone}`}
                        className="mt-2 inline-flex items-center gap-2 text-sm text-gray-600 hover:text-orange-700"
                      >
                        <AiOutlinePhone className="text-gray-400" />
                        {enquiry.phone}
                      </a> : <p className="mt-2 text-xs text-gray-500">Phone not provided</p>}
                    </div>
                  </div>
                  {(enquiry.subject_of_interest || enquiry.class_of_interest) && <p className="mt-3 text-xs text-gray-500">{[enquiry.subject_of_interest, enquiry.class_of_interest].filter(Boolean).join(" · ")}</p>}
                  {role === "admin" && (
                    <details className="group mt-4 rounded-xl border border-brand-orange/10 bg-brand-orange/[0.03] p-4">
                      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
                        <span>
                          <span className="block text-xs font-semibold text-brand-navy">
                            Assignment
                          </span>
                          <span className="mt-1 block text-sm text-gray-700">
                            {enquiry.assigned_to?.name
                              ? `Assigned to ${enquiry.assigned_to.name}`
                              : "Not assigned to staff"}
                          </span>
                        </span>
                        {staffLoading && (
                          <span className="text-xs text-gray-500">Loading staff...</span>
                        )}
                        <span className="text-xs font-semibold text-brand-orange">{enquiry.assigned_to ? "Change assignment" : "Assign staff"}<span className="ml-1 inline-block transition-transform group-open:rotate-180" aria-hidden="true">⌄</span></span>
                      </summary>

                      {staffError ? (
                        <p role="alert" className="mt-3 text-sm text-red-600">
                          {staffError}
                        </p>
                      ) : (
                        <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(180px,240px)_minmax(200px,1fr)_auto] lg:items-end">
                          <label className="text-xs font-semibold text-gray-600">
                            Assign to
                            <Select
                              aria-label={`Assign enquiry ${enquiry.id} to staff`}
                              value={assignmentStaffIds[String(enquiry.id)] ?? ""}
                              onValueChange={(value) =>
                                setAssignmentStaffIds((current) => ({
                                  ...current,
                                  [String(enquiry.id)]: value,
                                }))
                              }
                              options={[
                                { value: "", label: "Select staff" },
                                ...staff
                                  .filter((member) => member.id !== undefined)
                                  .map((member) => {
                                    const name = [member.first_name, member.last_name]
                                      .filter(Boolean)
                                      .join(" ");
                                    return {
                                      value: String(member.id),
                                      label: name ? `${name} (${member.email})` : member.email,
                                    };
                                  }),
                              ]}
                              disabled={staffLoading || assigningId === String(enquiry.id)}
                              className="mt-1.5 w-full"
                            />
                          </label>
                          <label className="text-xs font-semibold text-gray-600">
                            Assignment reason
                            <input
                              type="text"
                              value={assignmentReasons[String(enquiry.id)] ?? ""}
                              onChange={(event) =>
                                setAssignmentReasons((current) => ({
                                  ...current,
                                  [String(enquiry.id)]: event.target.value,
                                }))
                              }
                              disabled={assigningId === String(enquiry.id)}
                              placeholder="Optional note"
                              className="mt-1.5 w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm font-normal outline-none placeholder:text-gray-400 focus:border-orange-300 disabled:cursor-not-allowed disabled:opacity-60"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => void assignEnquiry(enquiry)}
                            disabled={
                              staffLoading ||
                              staff.length === 0 ||
                              assigningId === String(enquiry.id)
                            }
                            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                            style={{ background: ORANGE }}
                          >
                            {assigningId === String(enquiry.id) && (
                              <AiOutlineReload className="h-4 w-4 animate-spin" />
                            )}
                            {assigningId === String(enquiry.id)
                              ? "Assigning..."
                              : enquiry.assigned_to
                                ? "Reassign"
                                : "Assign"}
                          </button>
                        </div>
                      )}
                      {assignmentErrors[String(enquiry.id)] && (
                        <p role="alert" className="mt-3 text-sm text-red-600">
                          {assignmentErrors[String(enquiry.id)]}
                        </p>
                      )}
                    </details>
                  )}
                  <div className="mt-4 rounded-xl bg-[#F8F9FC] px-4 py-3">
                    <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-brand-navy">
                      <AiOutlineUser />
                      Message
                    </p>
                    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-700">
                      {enquiry.message}
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
                    <Link href={`/admin/enquiries/${enquiry.id}`} className="inline-flex items-center gap-2 rounded-xl bg-brand-orange px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-90">{enquiry.is_transferred ? "View enquiry & history" : "Manage enquiry & history"} →</Link>
                    {enquiry.mentor && <EnquiryMentorDetails mentor={enquiry.mentor} />}
                  </div>
                </article>
              ))}
            </div>
          )}

          {!error && !loading && (page > 1 || moreRecords) && (
            <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-white px-5 py-4">
              <button
                type="button"
                onClick={() => changePage(Math.max(1, page - 1))}
                disabled={page <= 1}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <AiOutlineLeft />
                Previous
              </button>
              <span className="text-sm text-gray-500">Page {page}</span>
              <button
                type="button"
                onClick={() => changePage(page + 1)}
                disabled={!moreRecords}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <AiOutlineRight />
              </button>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
