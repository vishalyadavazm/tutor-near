"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { FiExternalLink, FiX } from "react-icons/fi";
import mentorService, { type MentorDirectoryEntry } from "@/services/mentor.service";
import type { EnquiryUserRef } from "@/services/enquiry.service";
import { getApiErrorMessage } from "@/lib/api-error";
import { parseCalendarDate } from "@/lib/calendar";
import { formatExperience } from "@/utils/teacherDisplay";
import { getRole, subscribeToRoleChanges } from "@/utils/auth";

export function MentorContactDetails({ mentor }: { mentor: MentorDirectoryEntry }) {
  const profile = mentor.profile;
  const name = [mentor.first_name, mentor.last_name].filter(Boolean).join(" ").trim() || mentor.email || "Mentor";
  const birthDate = profile?.date_of_birth ? parseCalendarDate(profile.date_of_birth) : null;
  const fields: { label: string; value: ReactNode; wide?: boolean }[] = [
    {
      label: "Mobile number",
      value: mentor.phone && <a href={`tel:${mentor.phone}`} className="font-medium text-brand-orange hover:underline">{mentor.phone}</a>,
    },
    {
      label: "Email",
      value: mentor.email && <a href={`mailto:${mentor.email}`} className="text-brand-orange hover:underline">{mentor.email}</a>,
    },
    { label: "Current address", value: profile?.temp_address, wide: true },
    { label: "Permanent address", value: profile?.permanent_address, wide: true },
    { label: "Location", value: [profile?.city, profile?.state, profile?.country].filter(Boolean).join(", ") },
    { label: "Expertise", value: profile?.expertise },
    { label: "Experience", value: profile ? formatExperience(profile.total_expierence_in_years) : null },
    { label: "Availability", value: profile?.is_available === true ? "Available" : profile?.is_available === false ? "Unavailable" : null },
    { label: "Gender", value: profile?.gender },
    { label: "Date of birth", value: birthDate?.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) },
    { label: "Courses", value: profile?.courses_can_teach?.map((course) => course.name).join(", "), wide: true },
    { label: "Teaching modes", value: profile?.teaching_modes?.map((mode) => mode.name).join(", "), wide: true },
    { label: "Qualifications", value: profile?.highest_qualification?.map((qualification) => qualification.name).join(", "), wide: true },
    { label: "About", value: profile?.about, wide: true },
  ];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="break-words font-semibold text-brand-navy">{name}</h3>
        {profile && (
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${profile.is_verified ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"}`}>
            {profile.is_verified ? "Verified mentor" : "Not verified"}
          </span>
        )}
      </div>
      {!profile && <p className="mb-4 text-sm text-gray-500">This mentor has not created a profile. Account contact details are shown below.</p>}
      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        {fields.map((field) => (
          <div key={field.label} className={field.wide ? "sm:col-span-2" : undefined}>
            <dt className="font-medium text-brand-navy">{field.label}</dt>
            <dd className="mt-1 whitespace-pre-wrap break-words text-gray-600">{field.value || "Not provided"}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function MentorDetailsDisclosure({ mentor }: { mentor: EnquiryUserRef }) {
  const panelId = useId();
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; mentor: MentorDirectoryEntry | null; error: string } | null>(null);
  const requestKey = `${mentor.id}:${revision}`;
  const current = result?.key === requestKey ? result : null;

  useEffect(() => {
    if (!expanded) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") { event.preventDefault(); setExpanded(false); }
      if (event.key !== "Tab") return;
      const controls = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]') || []);
      const first = controls[0]; const last = controls.at(-1);
      if (!dialogRef.current?.contains(document.activeElement)) { event.preventDefault(); first?.focus(); return; }
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    document.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKey);
      previousFocus?.focus({ preventScroll: true });
    };
  }, [expanded]);

  useEffect(() => {
    if (!expanded || result?.key === requestKey) return;
    const controller = new AbortController();
    async function load() {
      try {
        const details = await mentorService.getProfileById(mentor.id, controller.signal);
        if (!controller.signal.aborted) {
          setResult({ key: requestKey, mentor: details, error: details ? "" : "This mentor's details are no longer available." });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          const message = axios.isAxiosError(error) ? getApiErrorMessage(error.response?.data) : null;
          setResult({ key: requestKey, mentor: null, error: message || "Unable to load mentor details. Please try again." });
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [expanded, mentor.id, requestKey, result?.key]);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={expanded}
        aria-controls={expanded ? panelId : undefined}
        onClick={() => setExpanded(true)}
        className="inline-flex items-center justify-center gap-2 rounded-xl border border-brand-orange/20 bg-brand-orange/5 px-4 py-2.5 text-xs font-semibold text-brand-orange transition hover:bg-brand-orange/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
      >
        View mentor details
        <FiExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
      </button>
      {expanded && createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-brand-navy/60 p-4 backdrop-blur-sm" onClick={(event) => { if (event.target === event.currentTarget) setExpanded(false); }}>
          <section ref={dialogRef} id={panelId} role="dialog" aria-modal="true" aria-labelledby={titleId} className="flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white text-gray-900 shadow-2xl">
            <div className="flex shrink-0 items-start justify-between gap-4 bg-brand-navy px-5 py-5 sm:px-6">
              <div><h2 id={titleId} className="text-lg font-semibold text-white">Mentor details</h2><p className="mt-1 break-all text-xs text-white/70">{mentor.name}</p></div>
              <button ref={closeRef} type="button" onClick={() => setExpanded(false)} aria-label="Close mentor details" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"><FiX className="h-4 w-4" /></button>
            </div>
            <div aria-busy={current === null} className="min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6">
          {!current ? (
            <p role="status" className="text-sm text-gray-500">Loading mentor details…</p>
          ) : current.error ? (
            <div role="alert" className="text-sm text-red-600">
              <p>{current.error}</p>
              <button type="button" onClick={() => setRevision((value) => value + 1)} className="mt-2 font-semibold underline">Try again</button>
            </div>
          ) : current.mentor && (
            <>
              <MentorContactDetails mentor={current.mentor} />
              <button type="button" onClick={() => setRevision((value) => value + 1)} className="mt-4 text-sm font-semibold text-brand-orange hover:underline">Refresh mentor details</button>
            </>
          )}
            </div>
          </section>
        </div>, document.body,
      )}
    </>
  );
}

export default function EnquiryMentorDetails({ mentor }: { mentor: EnquiryUserRef }) {
  const role = useSyncExternalStore(subscribeToRoleChanges, getRole, () => null);
  if (role !== "admin") return null;
  return <MentorDetailsDisclosure key={mentor.id} mentor={mentor} />;
}
