"use client";

import { useEffect, useId, useState, useSyncExternalStore, type ReactNode } from "react";
import axios from "axios";
import { FiChevronDown } from "react-icons/fi";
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
            <dt className="font-medium text-gray-700">{field.label}</dt>
            <dd className="mt-1 whitespace-pre-wrap break-words text-gray-600">{field.value || "Not provided"}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function MentorDetailsDisclosure({ mentor }: { mentor: EnquiryUserRef }) {
  const panelId = useId();
  const [expanded, setExpanded] = useState(false);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; mentor: MentorDirectoryEntry | null; error: string } | null>(null);
  const requestKey = `${mentor.id}:${revision}`;
  const current = result?.key === requestKey ? result : null;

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
    <section className="mt-4 rounded-xl border border-gray-200 bg-white">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={expanded ? panelId : undefined}
        onClick={() => setExpanded((value) => !value)}
        className="flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left text-sm font-semibold text-brand-orange transition hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
      >
        <span>{expanded ? "Hide mentor details" : "View mentor details"}</span>
        <FiChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`} />
      </button>
      {expanded && (
        <div id={panelId} role="region" aria-label={`Mentor details for ${mentor.name}`} aria-busy={current === null} className="border-t border-gray-100 p-4">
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
      )}
    </section>
  );
}

export default function EnquiryMentorDetails({ mentor }: { mentor: EnquiryUserRef }) {
  const role = useSyncExternalStore(subscribeToRoleChanges, getRole, () => null);
  if (role !== "admin") return null;
  return <MentorDetailsDisclosure key={mentor.id} mentor={mentor} />;
}
