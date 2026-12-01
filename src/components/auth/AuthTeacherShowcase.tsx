"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BsShieldCheck, BsStarFill } from "react-icons/bs";
import { FiArrowUpRight, FiMapPin } from "react-icons/fi";
import { FaBriefcase, FaGraduationCap } from "react-icons/fa";
import { getTopMentorsPage } from "@/services/public-mentor.service";
import { type DisplayTeacher, formatExperience, toDisplayTeacherFromPublic } from "@/utils/teacherDisplay";

function FeaturedTeacher({ teacher }: { teacher: DisplayTeacher }) {
  const [brokenPhoto, setBrokenPhoto] = useState<string | null>(null);
  const photo = teacher.photoUrl?.replace(/^http:\/\//i, "https://");
  const location = [...new Set([teacher.city, teacher.state].filter(Boolean))].join(", ");

  return (
    <article className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#20304F] text-white shadow-[0_16px_40px_-24px_rgba(0,0,0,0.5)]">
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-orange-200/70 to-transparent" />
      <div className="p-5 xl:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/15 bg-emerald-300/5 px-2.5 py-1 text-[10px] font-medium text-emerald-200"><BsShieldCheck className="h-3 w-3" aria-hidden="true" />Verified teacher</span>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-300"><BsStarFill className="h-3 w-3 text-amber-400" aria-hidden="true" />{teacher.rating === null ? "No ratings yet" : <><span className="text-sm font-semibold text-white">{teacher.rating.toFixed(1)}</span><span>({teacher.reviewCount} {teacher.reviewCount === 1 ? "rating" : "ratings"})</span></>}</span>
        </div>
        <div className="flex items-center gap-4">
          <div className="relative shrink-0">
            <div className="relative flex h-[72px] w-[72px] items-center justify-center overflow-hidden rounded-full bg-white/10 text-xl font-semibold text-orange-200 ring-4 ring-white/5">
              {teacher.initials}
              {photo && brokenPhoto !== photo && <img src={photo} alt={teacher.name} width={72} height={72} loading="lazy" onError={() => setBrokenPhoto(photo)} className="absolute inset-0 h-full w-full object-cover" />}
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#20304F] bg-emerald-300 text-[#20304F]" aria-hidden="true"><BsShieldCheck className="h-3 w-3" /></span>
          </div>
          <div className="min-w-0">
            <h2 className="break-words text-xl font-semibold leading-tight tracking-tight">{teacher.name}</h2>
            {teacher.expertise && <p className="mt-1.5 text-xs font-medium text-[#FFAD77]">{teacher.expertise}</p>}
            <p className={`mt-2.5 inline-flex items-center gap-1.5 text-[10px] ${teacher.isAvailable ? "text-emerald-200" : "text-slate-300"}`}><span className={`h-1.5 w-1.5 shrink-0 rounded-full ${teacher.isAvailable ? "bg-emerald-300" : "bg-slate-400"}`} />{teacher.isAvailable ? "Available to teach" : "Currently unavailable"}</p>
          </div>
        </div>
      </div>
      <div className="mx-5 border-t border-white/10 py-4 xl:mx-6">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
          <div>
            <dt className="flex items-center gap-1.5 text-[10px] text-slate-400"><FaBriefcase className="h-3 w-3" aria-hidden="true" />Experience</dt>
            <dd className="mt-1 text-xs leading-5 text-slate-200">{formatExperience(teacher.experienceYears)}</dd>
          </div>
          {location && <div>
            <dt className="flex items-center gap-1.5 text-[10px] text-slate-400"><FiMapPin className="h-3 w-3" aria-hidden="true" />Based in</dt>
            <dd className="mt-1 text-xs leading-5 text-slate-200">{location}</dd>
          </div>}
          {teacher.qualifications.length > 0 && <div className="col-span-2">
            <dt className="flex items-center gap-1.5 text-[10px] text-slate-400"><FaGraduationCap className="h-3.5 w-3.5" aria-hidden="true" />Qualifications</dt>
            <dd className="mt-1 text-xs leading-5 text-slate-200">{teacher.qualifications.join(", ")}</dd>
          </div>}
        </dl>
        {teacher.courses.length > 0 && <div className="mt-4">
          <p className="mb-2 text-[10px] text-slate-400">Courses</p>
          <div className="flex flex-wrap gap-1.5">{teacher.courses.slice(0, 3).map((course) => <span key={course} className="rounded-lg border border-orange-200/10 bg-orange-200/5 px-2.5 py-1.5 text-[10px] font-medium text-orange-100">{course}</span>)}</div>
        </div>}
      </div>
      {teacher.teachingModes.length > 0 && <div className="border-t border-white/10 bg-black/10 px-5 py-3 xl:px-6"><p className="text-[10px] text-slate-400">Teaching modes</p><p className="mt-1 text-xs leading-5 text-slate-200">{teacher.teachingModes.join(" · ")}</p></div>}
    </article>
  );
}

export default function AuthTeacherShowcase() {
  const [teacher, setTeacher] = useState<DisplayTeacher | null>(null);
  const [totalRecords, setTotalRecords] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    async function loadTeacher() {
      setLoading(true);
      setFailed(false);
      try {
        const page = await getTopMentorsPage(controller.signal, 1);
        if (!cancelled) {
          setTeacher(page.mentors[0] ? toDisplayTeacherFromPublic(page.mentors[0]) : null);
          setTotalRecords(page.totalRecords);
        }
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadTeacher();
    return () => { cancelled = true; controller.abort(); };
  }, [retry]);

  return (
    <div className="w-full max-w-sm">
      <p className="mb-3 text-xs font-medium text-slate-300">Featured teacher on TutorNear</p>
      {loading ? (
        <div role="status" className="rounded-2xl border border-white/15 bg-white/5 p-5"><span className="sr-only">Loading teacher preview...</span><div className="flex items-center gap-4"><div className="h-16 w-16 shrink-0 animate-pulse rounded-xl bg-white/10 motion-reduce:animate-none" /><div className="flex-1 space-y-3"><div className="h-4 w-2/3 rounded bg-white/10" /><div className="h-3 w-1/2 rounded bg-white/10" /></div></div><div className="mt-5 h-28 rounded bg-white/5" /></div>
      ) : failed ? (
        <div role="status" className="rounded-2xl border border-white/15 bg-white/5 p-6 text-sm text-slate-300"><p>Teacher preview is unavailable right now.</p><button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-3 font-semibold text-orange-200 underline underline-offset-4">Try again</button></div>
      ) : teacher ? <FeaturedTeacher key={teacher.id} teacher={teacher} /> : (
        <p className="rounded-2xl border border-white/15 bg-white/5 p-6 text-sm leading-6 text-slate-300">Teacher profiles will appear here when available.</p>
      )}
      {!loading && !failed && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
        {totalRecords !== null && <span>{totalRecords.toLocaleString()} verified {totalRecords === 1 ? "teacher" : "teachers"}</span>}
        <Link href="/#tutors" className="inline-flex items-center gap-1 font-medium text-orange-200 hover:text-white">Explore teachers<FiArrowUpRight aria-hidden="true" /></Link>
      </div>}
    </div>
  );
}
