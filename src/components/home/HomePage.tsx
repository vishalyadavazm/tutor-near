"use client";

import AccountActions from "@/components/common/AccountActions";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { FiArrowRight, FiBookOpen, FiCheck, FiChevronDown, FiMapPin, FiMenu, FiX } from "react-icons/fi";
import { BsHeartFill, BsShieldCheck, BsStarFill } from "react-icons/bs";
import { FaBriefcase, FaGraduationCap } from "react-icons/fa";
import AuthService from "@/services/auth.service";
import { getTopMentors } from "@/services/public-mentor.service";
import studentService, { type StudentPost } from "@/services/student.service";
import JobPostSlider from "@/components/student/JobPostSlider";
import HomeTestSeries from "@/components/home/HomeTestSeries";
import { getFeaturedCourses, teacherBrowseHref, testSeriesBrowseHref } from "@/lib/homepage";
import { type DisplayTeacher, formatExperience, toDisplayTeacherFromPublic } from "@/utils/teacherDisplay";
import { getIsAuthenticatedSnapshot, getIsTeacherSnapshot, subscribeToRoleChanges } from "@/utils/auth";

const PRIMARY_LINK = "inline-flex items-center justify-center gap-2.5 rounded-xl bg-brand-orange px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#cf5312] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-orange";
const NAV_LINKS = [
  { href: "#tutors", label: "Find tutors" },
  { href: "#test-series", label: "Test series" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#teach", label: "For teachers" },
  { href: "#faqs", label: "FAQs" },
];
const STEPS = [
  { title: "Browse teachers", description: "Sign in to search by course, class or city." },
  { title: "Compare profiles", description: "Check qualifications, experience, ratings and teaching modes." },
  { title: "Send an enquiry", description: "Contact an available teacher and track your enquiry in your account." },
];
const FAQS = [
  { question: "Can I take practice tests on TutorNear?", answer: "Yes. Sign in to explore published test series, resume unfinished tests while time remains, and review your scores and explanations. You can re-attempt active tests for practice; only your first attempt counts toward leaderboard rank." },
  { question: "Can I explore teachers before signing in?", answer: "Yes. You can see a selection of our top-rated, verified teachers here. Sign in to browse more teachers, view full profiles, like teachers and send enquiries." },
  { question: "How can I find a teacher for my course or city?", answer: "Sign in to browse the teacher directory. Search by course, class or city and use the filters to narrow down your options." },
  { question: "Can I find online and in-person teachers?", answer: "Teachers select their own teaching modes. Check each teacher’s profile to see whether they teach online, at home or at a teaching centre." },
  { question: "What does ‘currently unavailable’ mean?", answer: "The teacher has marked themselves as unavailable to teach. Their profile is still visible, but you cannot send them a new enquiry while they are unavailable." },
  { question: "How do I join as a teacher?", answer: "Create a teacher account, add your photo, qualifications, subjects and teaching modes, and submit your profile. Only verified teacher profiles appear in the public directory." },
];

function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" aria-label="TutorNear home" className="inline-flex shrink-0 items-center gap-2.5">
      <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${light ? "bg-white/10" : "bg-brand-navy"}`}><FaGraduationCap className="h-5 w-5 text-white" aria-hidden="true" /></span>
      <span className="leading-tight">
        <span className={`block text-lg font-bold tracking-tight ${light ? "text-white" : "text-brand-navy"}`}>Tutor<span className="text-brand-orange">Near</span></span>
        <span className={`text-[9px] font-medium uppercase tracking-[0.14em] ${light ? "text-slate-400" : "text-slate-500"}`}>Verified teachers</span>
      </span>
    </Link>
  );
}

function TeacherPreview({ teacher, index, isLoggedIn }: { teacher: DisplayTeacher; index: number; isLoggedIn: boolean }) {
  const [brokenPhoto, setBrokenPhoto] = useState(false);
  const photo = teacher.photoUrl?.replace(/^http:\/\//i, "https://");

  return (
    <Link
      href={teacherBrowseHref(isLoggedIn, `/teacher/${teacher.id}`)}
      className={`group min-w-0 items-center gap-3 rounded-2xl border border-white/70 bg-white p-4 text-brand-navy shadow-[0_10px_35px_-15px_rgba(0,0,0,0.35)] transition-transform duration-200 hover:-translate-y-1 motion-reduce:transform-none sm:gap-4 ${index > 0 ? "hidden sm:flex" : "flex"} ${index === 1 ? "sm:ml-8" : "sm:mr-8"}`}
    >
      <span className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl text-base font-semibold" style={{ backgroundColor: teacher.bg, color: teacher.color }}>
        {teacher.initials}
        {photo && !brokenPhoto && <img src={photo} alt="" width={56} height={56} onError={() => setBrokenPhoto(true)} className="absolute inset-0 h-full w-full object-cover" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-sm font-semibold"><span className="truncate">{teacher.name}</span><BsShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" title="Verified teacher" /></span>
        <span className="mt-1 block truncate text-xs text-slate-500">{teacher.expertise || teacher.courses[0] || "Teacher"}</span>
        <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
          {teacher.rating !== null && <span className="inline-flex items-center gap-1"><BsStarFill className="h-3 w-3 text-amber-500" aria-hidden="true" /><span className="font-semibold text-brand-navy">{teacher.rating.toFixed(1)}</span>({teacher.reviewCount})</span>}
          {teacher.city && <span className="inline-flex min-w-0 items-center gap-1"><FiMapPin className="h-3 w-3 shrink-0" aria-hidden="true" /><span className="truncate">{teacher.city}</span></span>}
        </span>
      </span>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange-50 text-brand-orange transition-colors group-hover:bg-brand-orange group-hover:text-white"><FiArrowRight className="h-4 w-4" aria-hidden="true" /></span>
    </Link>
  );
}

function TutorCard({ teacher: t, isLoggedIn }: { teacher: DisplayTeacher; isLoggedIn: boolean }) {
  const [brokenPhoto, setBrokenPhoto] = useState<string | null>(null);
  const [brokenBanner, setBrokenBanner] = useState<string | null>(null);
  const photo = t.photoUrl?.replace(/^http:\/\//i, "https://");
  const banner = t.bannerUrl?.replace(/^http:\/\//i, "https://");
  const place = [...new Set([t.city, t.state].filter(Boolean))].join(", ");

  return (
    <article className="group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_18px_-12px_rgba(21,33,61,0.2)] transition-all duration-200 hover:-translate-y-1 hover:border-orange-200 hover:shadow-[0_16px_35px_-18px_rgba(21,33,61,0.3)] motion-reduce:transform-none">
      <div className="relative h-28 bg-gradient-to-br from-brand-navy to-[#354b76]">
        {banner && brokenBanner !== banner && <img src={banner} alt="" width={640} height={160} loading="lazy" onError={() => setBrokenBanner(banner)} className="absolute inset-0 h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/15 to-transparent" />
        <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-brand-navy">
          <BsStarFill className="h-3 w-3 text-amber-500" aria-hidden="true" />
          {t.rating === null ? "No ratings yet" : <>{t.rating.toFixed(1)}<span className="font-normal text-slate-500">({t.reviewCount})</span></>}
        </span>
        <div className="absolute -bottom-7 left-5 flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border-4 border-white text-lg font-bold shadow-sm" style={{ backgroundColor: t.bg, color: t.color }}>
          {t.initials}
          {photo && brokenPhoto !== photo && <img src={photo} alt={t.name} width={64} height={64} loading="lazy" onError={() => setBrokenPhoto(photo)} className="absolute inset-0 h-full w-full object-cover" />}
        </div>
      </div>
      <div className="flex flex-1 flex-col p-5 pt-10">
        <div className="flex items-start justify-between gap-3">
          <h3 className="flex min-w-0 items-center gap-1.5 text-base font-bold text-brand-navy"><span className="truncate">{t.name}</span>{t.verified && <BsShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" title="Verified teacher" />}</h3>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs text-slate-500" aria-label={`${t.totalLikes} likes`}><BsHeartFill className="h-3 w-3 text-rose-400" aria-hidden="true" />{t.totalLikes}</span>
        </div>
        <p className="mt-1 line-clamp-1 text-sm font-medium text-brand-orange">{t.expertise || "Teacher"}</p>
        <p className={`mt-2 flex items-center gap-1.5 text-[11px] font-medium ${t.isAvailable ? "text-emerald-700" : "text-slate-500"}`}><span className={`h-1.5 w-1.5 rounded-full ${t.isAvailable ? "bg-emerald-500" : "bg-slate-400"}`} />{t.isAvailable ? "Available to teach" : "Currently unavailable"}</p>
        <div className="mt-4 space-y-2 text-xs leading-5 text-slate-600">
          {place && <p className="flex items-start gap-2"><FiMapPin className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" /><span>{place}</span></p>}
          <p className="flex items-start gap-2"><FaBriefcase className="mt-1 h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" /><span>{formatExperience(t.experienceYears)}</span></p>
          {t.qualifications.length > 0 && <p className="flex items-start gap-2"><FaGraduationCap className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" /><span className="line-clamp-1" title={t.qualifications.join(", ")}>{t.qualifications.join(", ")}</span></p>}
        </div>
        {t.about && <p className="mt-4 line-clamp-2 text-xs leading-5 text-slate-500">{t.about}</p>}
        {t.courses.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{t.courses.slice(0, 2).map((course) => <span key={course} className="max-w-full truncate rounded-md bg-[#FFF4ED] px-2 py-1 text-[11px] text-[#9a4819]">{course}</span>)}{t.courses.length > 2 && <span className="py-1 text-[11px] text-slate-500">+{t.courses.length - 2} more</span>}</div>}
        {t.teachingModes.length > 0 && <p className="mt-3 text-[11px] font-medium text-slate-500">{t.teachingModes.join(" · ")}</p>}
        <div className="mt-auto pt-5"><Link href={teacherBrowseHref(isLoggedIn, `/teacher/${t.id}`)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-navy px-3 py-3 text-xs font-semibold text-white transition-colors hover:bg-brand-orange">{isLoggedIn ? "View Profile" : "Sign in to view profile"}<FiArrowRight aria-hidden="true" /></Link></div>
      </div>
    </article>
  );
}

export default function HomePage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [teachers, setTeachers] = useState<DisplayTeacher[]>([]);
  const [teachersLoading, setTeachersLoading] = useState(true);
  const [teachersError, setTeachersError] = useState(false);
  const [teachersRetry, setTeachersRetry] = useState(0);
  const [posts, setPosts] = useState<StudentPost[]>([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [postsError, setPostsError] = useState(false);
  const [postsRetry, setPostsRetry] = useState(0);
  const isLoggedIn = useSyncExternalStore(subscribeToRoleChanges, getIsAuthenticatedSnapshot, () => false);
  const isTeacher = useSyncExternalStore(subscribeToRoleChanges, getIsTeacherSnapshot, () => false);
  const courses = getFeaturedCourses(teachers);
  const browseHref = teacherBrowseHref(isLoggedIn);
  const teachHref = isLoggedIn ? "/profile" : "/register?role=teacher";
  const testsHref = testSeriesBrowseHref(isLoggedIn);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    async function loadTeachers() {
      setTeachersLoading(true);
      setTeachersError(false);
      try {
        const records = await getTopMentors(controller.signal);
        if (!cancelled) setTeachers(records.map(toDisplayTeacherFromPublic));
      } catch {
        if (!cancelled) setTeachersError(true);
      } finally {
        if (!cancelled) setTeachersLoading(false);
      }
    }
    void loadTeachers();
    return () => { cancelled = true; controller.abort(); };
  }, [teachersRetry]);

  useEffect(() => {
    if (!isLoggedIn) return;
    let cancelled = false;
    async function loadPosts() {
      setPostsLoading(true);
      setPostsError(false);
      try {
        const records = await studentService.getPosts();
        const today = new Date().toISOString().slice(0, 10);
        const activePosts = records.filter((post) => post.is_active && (!post.valid_uptp || post.valid_uptp >= today));
        activePosts.sort((a, b) => Date.parse(b.created_t) - Date.parse(a.created_t) || b.id - a.id);
        if (!cancelled) setPosts(activePosts);
      } catch {
        if (!cancelled) setPostsError(true);
      } finally {
        if (!cancelled) setPostsLoading(false);
      }
    }
    void loadPosts();
    return () => { cancelled = true; };
  }, [postsRetry, isLoggedIn]);

  return (
    <div className="min-h-screen bg-white text-brand-navy selection:bg-orange-100">
      <a href="#main-content" className="sr-only z-50 rounded-lg bg-white p-3 text-sm font-semibold focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
      <header className="sticky top-0 z-40 border-b border-slate-100 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <Brand />
          <nav aria-label="Main navigation" className="hidden items-center gap-7 lg:flex">{NAV_LINKS.map((link) => <a key={link.href} href={link.href} className="text-sm font-medium text-slate-600 transition-colors hover:text-brand-orange">{link.label}</a>)}</nav>
          <div className="flex items-center gap-3 sm:gap-5">
            {isLoggedIn ? <AccountActions /> : <><Link href="/login" className="text-sm font-semibold text-slate-600 hover:text-brand-orange">Sign in</Link><Link href="/register?role=student" className={`${PRIMARY_LINK} hidden sm:inline-flex`}>Get started<FiArrowRight aria-hidden="true" /></Link></>}
            <button type="button" aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} aria-controls="mobile-navigation" onClick={() => setMenuOpen(!menuOpen)} className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 lg:hidden">{menuOpen ? <FiX className="h-5 w-5" /> : <FiMenu className="h-5 w-5" />}</button>
          </div>
        </div>
        {menuOpen && <nav id="mobile-navigation" aria-label="Mobile navigation" className="border-t border-slate-100 px-5 pb-5 pt-3 lg:hidden">{NAV_LINKS.map((link) => <a key={link.href} href={link.href} onClick={() => setMenuOpen(false)} className="block py-3 text-sm font-medium text-slate-600">{link.label}</a>)}{isLoggedIn ? <button type="button" onClick={() => AuthService.logout()} className="py-3 text-sm font-semibold text-brand-orange">Logout</button> : <Link href="/register?role=student" className={`${PRIMARY_LINK} mt-2 w-full`}>Create an account</Link>}</nav>}
      </header>

      <main id="main-content">
        <section className="bg-[#F7F6F2] px-4 pb-7 pt-4 sm:px-6 sm:pb-10 sm:pt-6">
          <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[28px] bg-brand-navy">
            <div aria-hidden="true" className="pointer-events-none absolute -right-28 -top-36 h-[620px] w-[620px] rounded-full border-[70px] border-white/[0.025]" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-64 right-24 h-[480px] w-[480px] rounded-full border border-white/10" />
            <div className="relative grid items-center gap-9 px-6 py-10 sm:px-10 sm:py-12 md:grid-cols-[1.15fr_1fr] lg:gap-14 lg:px-12 lg:py-14">
              <div>
                <p className="mb-5 flex items-center gap-2 text-xs font-medium tracking-wide text-orange-200"><span className="h-1.5 w-1.5 rounded-full bg-brand-orange" />For students &amp; parents</p>
                <h1 className="max-w-xl text-[36px] font-semibold leading-[1.12] tracking-tight text-white sm:text-5xl lg:text-[52px]">Find a teacher<br /><span className="text-[#FFAD77]">you can learn with.</span></h1>
                <p className="mt-5 max-w-md text-sm leading-7 text-slate-300 sm:text-base">Connect with verified teachers who match what you want to learn. Practise with test series and review your results as you prepare.</p>
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <a href="#tutors" className={`${PRIMARY_LINK} px-6`}>Explore teachers<FiArrowRight aria-hidden="true" /></a>
                  <a href="#test-series" className="inline-flex items-center justify-center rounded-xl border border-white/25 px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-white/10">Explore test series</a>
                </div>
                <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-300">
                  <span className="inline-flex items-center gap-1.5"><BsShieldCheck className="h-3.5 w-3.5 text-[#FFAD77]" aria-hidden="true" />Verified profiles</span>
                  <span className="inline-flex items-center gap-1.5"><FiCheck className="h-3.5 w-3.5 text-[#FFAD77]" aria-hidden="true" />Online &amp; in person</span>
                </div>
              </div>
              <div className="mx-auto w-full max-w-md lg:mx-0 lg:ml-auto">
                <div className="mb-4 flex items-center justify-between gap-3 px-1 text-[11px] font-medium text-slate-300"><span>Meet our teachers</span><span className="text-slate-400">Verified on TutorNear</span></div>
                <div className="space-y-3">
                  {teachersLoading ? Array.from({ length: 3 }, (_, index) => <div key={index} aria-hidden="true" className={`h-[112px] items-center gap-4 rounded-2xl bg-white/10 p-4 ${index > 0 ? "hidden sm:flex" : "flex"} ${index === 1 ? "sm:ml-8" : "sm:mr-8"}`}><div className="h-14 w-14 shrink-0 animate-pulse rounded-xl bg-white/10 motion-reduce:animate-none" /><div className="flex-1 space-y-3"><div className="h-3 w-2/3 rounded bg-white/15" /><div className="h-2 w-1/2 rounded bg-white/10" /></div></div>) : !teachersError && teachers.length > 0 ? teachers.slice(0, 3).map((teacher, index) => <TeacherPreview key={teacher.id} teacher={teacher} index={index} isLoggedIn={isLoggedIn} />) : <div className="rounded-2xl border border-white/15 bg-white/5 p-7"><FiBookOpen className="mb-5 h-8 w-8 text-[#FFAD77]" aria-hidden="true" /><p className="text-lg font-medium text-white">Your subject. Your choice of teacher.</p><p className="mt-3 text-sm leading-6 text-slate-300">View qualifications, teaching modes and availability before getting in touch.</p></div>}
                </div>
                <p className="mt-4 px-1 text-[11px] leading-5 text-slate-400">Sign in to see full profiles and send enquiries.</p>
              </div>
            </div>
          </div>
        </section>

        <section id="tutors" aria-labelledby="tutors-heading" className="scroll-mt-24 bg-[#F7F6F2] px-5 pb-12 pt-3 sm:px-8 sm:pb-16 sm:pt-5">
          <div className="mx-auto max-w-7xl">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div><h2 id="tutors-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">Top-rated tutors</h2><p className="mt-2 text-sm text-slate-500">Find the experience and teaching style that works for you.</p></div>
              <Link href={browseHref} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-brand-navy transition-colors hover:border-brand-orange hover:text-brand-orange">{isLoggedIn ? "View all tutors" : "Sign in to view more tutors"}<FiArrowRight aria-hidden="true" /></Link>
            </div>
            <div aria-busy={teachersLoading} className="grid grid-cols-1 items-stretch gap-5 md:grid-cols-2 xl:grid-cols-3">
              {teachersLoading ? <><span role="status" className="sr-only">Loading teachers...</span>{Array.from({ length: 9 }, (_, index) => <div key={index} aria-hidden="true" className="h-[430px] rounded-2xl border border-slate-200 bg-white p-5"><div className="h-24 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none" /><div className="mt-6 h-5 w-2/3 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" /><div className="mt-4 h-3 w-1/2 rounded bg-slate-100" /><div className="mt-8 h-20 rounded bg-slate-50" /></div>)}</> : teachersError ? <div role="alert" className="col-span-full rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center"><p className="text-sm text-slate-600">We couldn&apos;t load tutors right now.</p><button type="button" onClick={() => setTeachersRetry((count) => count + 1)} className="mt-3 text-sm font-semibold text-brand-orange underline underline-offset-4">Try again</button></div> : teachers.length > 0 ? teachers.map((teacher) => <TutorCard key={teacher.id} teacher={teacher} isLoggedIn={isLoggedIn} />) : <p role="status" className="col-span-full rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">No tutor profiles are available yet. Please check back soon.</p>}
            </div>
            {!isLoggedIn && teachers.length > 0 && !teachersError && <p className="mt-5 text-center text-xs leading-5 text-slate-500">Sign in to view full profiles, like teachers and send enquiries.</p>}
          </div>
        </section>

        {courses.length > 0 && !teachersError && (
          <section aria-labelledby="subjects-heading" className="px-5 py-12 sm:px-8 sm:py-16">
            <div className="mx-auto max-w-7xl">
              <h2 id="subjects-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">What would you like to learn?</h2>
              <p className="mt-2 text-sm text-slate-500">Courses taught by our featured teachers</p>
              <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {courses.map((course, index) => (
                  <Link key={course} href={teacherBrowseHref(isLoggedIn, `/student?${new URLSearchParams({ search: course })}`)} className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition-colors hover:border-brand-orange hover:bg-[#FFF9F4]">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${index % 3 === 0 ? "bg-[#FFF0E5] text-[#C35B22]" : index % 3 === 1 ? "bg-[#EAF0FB] text-[#3D5E91]" : "bg-[#EDF5EF] text-[#42724C]"}`}><FiBookOpen className="h-4 w-4" aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1 text-xs font-medium leading-5">{course}</span>
                    <FiArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-brand-orange" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        <HomeTestSeries href={testsHref} isLoggedIn={isLoggedIn} />

        <section id="how-it-works" aria-labelledby="steps-heading" className="scroll-mt-24 border-y border-slate-100 bg-[#FAFAFC] px-5 py-12 sm:px-8 sm:py-16">
          <div className="mx-auto max-w-7xl">
            <h2 id="steps-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">How it works</h2>
            <p className="mt-2 text-sm text-slate-500">From exploring profiles to getting in touch.</p>
            <ol className="mt-8 grid gap-5 md:grid-cols-3">
              {STEPS.map(({ title, description }, index) => (
                <li key={title} className="relative rounded-2xl border border-slate-200/80 bg-white p-6">
                  <span className="mb-5 block text-3xl font-semibold tracking-tight text-[#EBC5AB]">0{index + 1}</span>
                  <h3 className="text-base font-semibold">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {isLoggedIn && (postsLoading || postsError || posts.length > 0) && <section aria-label="Featured job posts" className="border-y border-slate-100 bg-slate-50 px-5 py-10 sm:px-8"><div className="mx-auto max-w-7xl"><h2 className="mb-5 text-lg font-bold">Community updates</h2>{postsLoading ? <div role="status" className="h-40 animate-pulse rounded-2xl bg-slate-200 motion-reduce:animate-none"><span className="sr-only">Loading updates...</span></div> : postsError ? <div role="alert" className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600"><p>Couldn&apos;t load community updates.</p><button type="button" onClick={() => setPostsRetry((count) => count + 1)} className="mt-2 font-semibold text-brand-orange underline">Try again</button></div> : <JobPostSlider posts={posts} />}</div></section>}

        <section id="teach" aria-labelledby="teach-heading" className="scroll-mt-24 px-5 py-12 sm:px-8 sm:py-16">
          <div className="relative mx-auto flex max-w-7xl flex-col justify-between gap-7 overflow-hidden rounded-3xl bg-[#FFE9D9] px-7 py-9 sm:px-10 sm:py-11 lg:flex-row lg:items-center lg:gap-12">
            <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-36 h-96 w-96 rounded-full border-[48px] border-[#F7DAC5]" />
            <div className="relative max-w-2xl">
              <p className="mb-3 text-xs font-semibold text-[#9C4B20]">FOR TEACHERS</p>
              <h2 id="teach-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">Teach with TutorNear</h2>
              <p className="mt-3 max-w-xl text-sm leading-7 text-[#745847]">Create your teacher profile. Add your subjects, qualifications and teaching modes, and let students know when you’re available.</p>
            </div>
            <Link href={teachHref} className="relative inline-flex shrink-0 items-center justify-center gap-3 self-start rounded-xl bg-brand-navy px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#263b64] lg:self-auto">{isLoggedIn ? (isTeacher ? "Manage teacher profile" : "Go to my profile") : "Join as a teacher"}<FiArrowRight aria-hidden="true" /></Link>
          </div>
        </section>

        <section id="faqs" aria-labelledby="faqs-heading" className="scroll-mt-24 px-5 py-10 sm:px-8 sm:py-12">
          <div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-[1fr_2fr] lg:gap-16">
            <div><h2 id="faqs-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">Frequently asked questions</h2><p className="mt-3 max-w-xs text-sm leading-6 text-slate-500">About finding a teacher and using TutorNear.</p></div>
            <div className="divide-y divide-slate-200 border-y border-slate-200">
              {FAQS.map((faq) => (
                <details key={faq.question} className="group open:pb-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-sm font-medium [&::-webkit-details-marker]:hidden">{faq.question}<FiChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden="true" /></summary>
                  <p className="pr-6 text-sm leading-6 text-slate-500">{faq.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-brand-navy px-5 pb-7 pt-12 text-slate-400 sm:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-9 sm:grid-cols-[1.5fr_1fr_1fr]">
            <div><Brand light /><p className="mt-4 max-w-xs text-sm leading-6">Find verified teachers, practise with test series and review your results on TutorNear.</p></div>
            <div><h2 className="text-xs font-semibold uppercase tracking-wider text-white">Explore</h2><nav aria-label="Footer explore" className="mt-4 flex flex-col items-start gap-3 text-sm"><a href="#tutors" className="hover:text-white">Find teachers</a><Link href={testsHref} className="hover:text-white">Test series</Link><a href="#how-it-works" className="hover:text-white">How it works</a><a href="#faqs" className="hover:text-white">Frequently asked questions</a></nav></div>
            <div><h2 className="text-xs font-semibold uppercase tracking-wider text-white">Your account</h2><nav aria-label="Footer account" className="mt-4 flex flex-col items-start gap-3 text-sm">{isLoggedIn ? <><Link href="/profile" className="hover:text-white">My profile</Link><Link href="/student" className="hover:text-white">Browse teachers</Link></> : <><Link href="/login" className="hover:text-white">Sign in</Link><Link href="/register?role=student" className="hover:text-white">Create a student account</Link><Link href="/register?role=teacher" className="hover:text-white">Join as a teacher</Link></>}</nav></div>
          </div>
          <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs"><p>© {new Date().getFullYear()} TutorNear. All rights reserved.</p><a href="#main-content" className="hover:text-white">Back to top ↑</a></div>
        </div>
      </footer>
    </div>
  );
}
