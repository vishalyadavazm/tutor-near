"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { FiArrowRight, FiBookOpen, FiCheck, FiChevronDown, FiMapPin, FiMenu, FiMessageCircle, FiSearch, FiShield, FiSliders, FiUsers, FiX } from "react-icons/fi";
import { BsHeartFill, BsShieldCheck, BsStarFill } from "react-icons/bs";
import { FaBriefcase, FaGraduationCap } from "react-icons/fa";
import AuthService from "@/services/auth.service";
import { getTopMentors } from "@/services/public-mentor.service";
import studentService, { type StudentPost } from "@/services/student.service";
import JobPostSlider from "@/components/student/JobPostSlider";
import { getFeaturedCourses, teacherBrowseHref } from "@/lib/homepage";
import { type DisplayTeacher, formatExperience, toDisplayTeacherFromPublic } from "@/utils/teacherDisplay";
import { getIsAuthenticatedSnapshot, getIsTeacherSnapshot, subscribeToRoleChanges } from "@/utils/auth";

const PRIMARY_LINK = "inline-flex items-center justify-center gap-2 rounded-xl bg-brand-orange px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#cf5312] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-orange";
const NAV_LINKS = [
  { href: "#tutors", label: "Find tutors" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#teach", label: "For teachers" },
  { href: "#faqs", label: "FAQs" },
];
const STEPS = [
  { icon: FiSearch, title: "Find your subject", description: "Sign in to search teachers by course, class or city and narrow down your options." },
  { icon: FiSliders, title: "Find your fit", description: "Compare experience, qualifications, teaching modes and ratings on teacher profiles." },
  { icon: FiMessageCircle, title: "Start a conversation", description: "Send an enquiry to an available teacher and keep track of it in your account." },
];
const FAQS = [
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

function TutorCard({ teacher: t, isLoggedIn }: { teacher: DisplayTeacher; isLoggedIn: boolean }) {
  const [brokenPhoto, setBrokenPhoto] = useState<string | null>(null);
  const [brokenBanner, setBrokenBanner] = useState<string | null>(null);
  const photo = t.photoUrl?.replace(/^http:\/\//i, "https://");
  const banner = t.bannerUrl?.replace(/^http:\/\//i, "https://");
  const place = [...new Set([t.city, t.state].filter(Boolean))].join(", ");

  return (
    <article className="flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md">
      <div className="relative h-24 bg-gradient-to-br from-brand-navy to-[#354b76]">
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
        {t.courses.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{t.courses.slice(0, 2).map((course) => <span key={course} className="max-w-full truncate rounded-md bg-slate-50 px-2 py-1 text-[11px] text-slate-600">{course}</span>)}{t.courses.length > 2 && <span className="py-1 text-[11px] text-slate-500">+{t.courses.length - 2} more</span>}</div>}
        {t.teachingModes.length > 0 && <p className="mt-3 text-[11px] font-medium text-slate-500">{t.teachingModes.join(" · ")}</p>}
        <div className="mt-auto pt-5"><Link href={teacherBrowseHref(isLoggedIn, `/teacher/${t.id}`)} className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-brand-navy transition-colors hover:border-brand-navy hover:bg-slate-50">{isLoggedIn ? "View Profile" : "Sign in to view profile"}<FiArrowRight aria-hidden="true" /></Link></div>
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
            {isLoggedIn ? <><Link href="/profile" className="text-sm font-semibold hover:text-brand-orange">My profile</Link><button type="button" onClick={() => AuthService.logout()} className="hidden rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 sm:block">Logout</button></> : <><Link href="/login" className="text-sm font-semibold text-slate-600 hover:text-brand-orange">Sign in</Link><Link href="/register?role=student" className={`${PRIMARY_LINK} hidden sm:inline-flex`}>Get started<FiArrowRight aria-hidden="true" /></Link></>}
            <button type="button" aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} aria-controls="mobile-navigation" onClick={() => setMenuOpen(!menuOpen)} className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 lg:hidden">{menuOpen ? <FiX className="h-5 w-5" /> : <FiMenu className="h-5 w-5" />}</button>
          </div>
        </div>
        {menuOpen && <nav id="mobile-navigation" aria-label="Mobile navigation" className="border-t border-slate-100 px-5 pb-5 pt-3 lg:hidden">{NAV_LINKS.map((link) => <a key={link.href} href={link.href} onClick={() => setMenuOpen(false)} className="block py-3 text-sm font-medium text-slate-600">{link.label}</a>)}{isLoggedIn ? <button type="button" onClick={() => AuthService.logout()} className="py-3 text-sm font-semibold text-brand-orange">Logout</button> : <Link href="/register?role=student" className={`${PRIMARY_LINK} mt-2 w-full`}>Create an account</Link>}</nav>}
      </header>

      <main id="main-content">
        <section className="relative overflow-hidden border-b border-slate-100 bg-[#FAF9F6]">
          <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-40 h-[600px] w-[600px] rounded-full bg-[#FBE7DA]/50 blur-3xl" />
          <div className="relative mx-auto grid max-w-7xl gap-10 px-5 pb-10 pt-12 sm:px-8 sm:pb-12 sm:pt-16 lg:grid-cols-[1.35fr_0.8fr] lg:items-center lg:gap-16 lg:py-20">
            <div>
              <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-orange-100 bg-white px-3 py-1.5 text-xs font-semibold text-brand-orange"><FiShield className="h-3.5 w-3.5" aria-hidden="true" />Learn with verified teachers</p>
              <h1 className="max-w-2xl text-4xl font-bold leading-[1.15] tracking-tight sm:text-5xl lg:text-[56px]">The right teacher.<br /><span className="text-brand-orange">Your next step.</span></h1>
              <p className="mt-5 max-w-lg text-base leading-7 text-slate-600">Find a teacher for your subject, your goals and your way of learning. Explore verified profiles and connect when you find the right fit.</p>
              <div className="mt-7 flex flex-wrap items-center gap-4"><a href="#tutors" className={PRIMARY_LINK}>Explore teachers<FiArrowRight aria-hidden="true" /></a><a href="#how-it-works" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-brand-orange">See how it works<FiChevronDown aria-hidden="true" /></a></div>
            </div>
            <aside aria-label="A better way to choose a teacher" className="relative hidden rounded-3xl bg-brand-navy p-7 text-white shadow-[0_18px_60px_-25px_rgba(21,33,61,0.5)] sm:p-8 lg:block">
              <div className="mb-6 flex items-center justify-between"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10"><FaGraduationCap className="h-5 w-5 text-orange-300" aria-hidden="true" /></span><span className="rounded-full border border-white/15 px-3 py-1 text-[10px] font-medium uppercase tracking-widest text-slate-300">Your learning, your choice</span></div>
              <h2 className="text-2xl font-semibold tracking-tight">More than a name<br />on a list.</h2><p className="mt-3 text-sm leading-6 text-slate-300">Get to know the teacher before you get in touch.</p>
              <ul className="mt-6 space-y-4 text-sm">{["Verified teacher profiles", "Experience and qualifications", "Ratings, subjects and teaching modes"].map((item) => <li key={item} className="flex items-center gap-3"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-400/15"><FiCheck className="h-3 w-3 text-orange-300" aria-hidden="true" /></span>{item}</li>)}</ul>
              <div className="mt-7 border-t border-white/10 pt-5 text-xs leading-5 text-slate-400">Browse a preview below. Sign in for full profiles and enquiries.</div>
            </aside>
          </div>
        </section>

        <section id="tutors" aria-labelledby="tutors-heading" className="scroll-mt-24 bg-[#F7F8FB] px-5 py-14 sm:px-8 sm:py-20">
          <div className="mx-auto max-w-7xl">
            <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-orange">A good place to begin</p><h2 id="tutors-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">Top-rated tutors</h2><p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">Real teacher profiles. Ratings, experience and subjects to help you choose.</p></div><Link href={browseHref} className="inline-flex items-center gap-2 text-sm font-semibold text-brand-orange hover:underline">{isLoggedIn ? "View all tutors" : "Sign in to view more tutors"}<FiArrowRight aria-hidden="true" /></Link></div>
            <div aria-busy={teachersLoading} className="grid grid-cols-1 items-stretch gap-5 md:grid-cols-2 xl:grid-cols-3">
              {teachersLoading ? <><span role="status" className="sr-only">Loading teachers...</span>{Array.from({ length: 9 }, (_, index) => <div key={index} aria-hidden="true" className="h-[430px] rounded-2xl border border-slate-200 bg-white p-5"><div className="h-24 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none" /><div className="mt-6 h-5 w-2/3 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" /><div className="mt-4 h-3 w-1/2 rounded bg-slate-100" /><div className="mt-8 h-20 rounded bg-slate-50" /></div>)}</> : teachersError ? <div role="alert" className="col-span-full rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center"><p className="text-sm text-slate-600">We couldn&apos;t load tutors right now.</p><button type="button" onClick={() => setTeachersRetry((count) => count + 1)} className="mt-3 text-sm font-semibold text-brand-orange underline underline-offset-4">Try again</button></div> : teachers.length > 0 ? teachers.map((teacher) => <TutorCard key={teacher.id} teacher={teacher} isLoggedIn={isLoggedIn} />) : <p role="status" className="col-span-full rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">No tutor profiles are available yet. Please check back soon.</p>}
            </div>
            {!isLoggedIn && teachers.length > 0 && !teachersError && <p className="mt-6 flex items-center justify-center gap-2 text-center text-xs leading-5 text-slate-500"><FiUsers className="hidden h-4 w-4 shrink-0 sm:block" aria-hidden="true" />Sign in to view full profiles, like teachers and send enquiries.</p>}
          </div>
        </section>

        {courses.length > 0 && !teachersError && <section aria-labelledby="subjects-heading" className="border-b border-slate-100 px-5 py-12 sm:px-8"><div className="mx-auto max-w-7xl"><div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><h2 id="subjects-heading" className="text-lg font-bold">What would you like to learn?</h2><p className="text-xs text-slate-500">Courses taught by our featured teachers</p></div><div className="mt-5 flex flex-wrap gap-2.5">{courses.map((course) => <Link key={course} href={teacherBrowseHref(isLoggedIn, `/student?${new URLSearchParams({ search: course })}`)} className="inline-flex max-w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-600 transition-colors hover:border-orange-200 hover:bg-orange-50 hover:text-brand-orange"><FiBookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span className="truncate">{course}</span><FiArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" /></Link>)}</div></div></section>}

        <section id="how-it-works" aria-labelledby="steps-heading" className="scroll-mt-24 px-5 py-14 sm:px-8 sm:py-20"><div className="mx-auto max-w-7xl"><div className="max-w-xl"><p className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-orange">Keep it simple</p><h2 id="steps-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">From looking to learning.</h2><p className="mt-3 text-sm leading-6 text-slate-500">A few thoughtful steps to find the right teaching support.</p></div><div className="mt-9 grid gap-5 md:grid-cols-3">{STEPS.map(({ icon: Icon, title, description }, index) => <div key={title} className="rounded-2xl border border-slate-200 p-6 sm:p-7"><div className="mb-6 flex items-center justify-between"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-50 text-brand-orange"><Icon className="h-5 w-5" aria-hidden="true" /></span><span className="text-xs font-medium tabular-nums text-slate-400">0{index + 1}</span></div><h3 className="text-base font-bold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-500">{description}</p></div>)}</div></div></section>

        {isLoggedIn && (postsLoading || postsError || posts.length > 0) && <section aria-label="Featured job posts" className="border-y border-slate-100 bg-slate-50 px-5 py-10 sm:px-8"><div className="mx-auto max-w-7xl"><h2 className="mb-5 text-lg font-bold">Community updates</h2>{postsLoading ? <div role="status" className="h-40 animate-pulse rounded-2xl bg-slate-200 motion-reduce:animate-none"><span className="sr-only">Loading updates...</span></div> : postsError ? <div role="alert" className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600"><p>Couldn&apos;t load community updates.</p><button type="button" onClick={() => setPostsRetry((count) => count + 1)} className="mt-2 font-semibold text-brand-orange underline">Try again</button></div> : <JobPostSlider posts={posts} />}</div></section>}

        <section id="teach" aria-labelledby="teach-heading" className="scroll-mt-24 px-5 pb-14 sm:px-8 sm:pb-20"><div className="mx-auto grid max-w-7xl gap-8 overflow-hidden rounded-3xl bg-brand-navy p-7 text-white sm:p-10 lg:grid-cols-[1.3fr_1fr] lg:gap-16 lg:p-12"><div><p className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-orange-300">For teachers</p><h2 id="teach-heading" className="max-w-md text-2xl font-bold leading-tight tracking-tight sm:text-3xl">You bring the knowledge.<br />Let students find you.</h2><p className="mt-4 max-w-md text-sm leading-6 text-slate-300">Build a profile that shows what you teach, how you teach and the experience you bring.</p><Link href={teachHref} className={`${PRIMARY_LINK} mt-6`}>{isLoggedIn ? (isTeacher ? "Manage teacher profile" : "Go to my profile") : "Join as a teacher"}<FiArrowRight aria-hidden="true" /></Link></div><ul className="grid content-center gap-5">{[{ title: "Show your expertise", text: "Add your subjects, courses and qualifications." }, { title: "Teach your way", text: "Select your teaching modes and update your availability." }, { title: "Make your profile count", text: "Add a photo and introduction so students can get to know you." }].map((item) => <li key={item.title} className="flex gap-3"><FiCheck className="mt-1 h-4 w-4 shrink-0 text-orange-300" aria-hidden="true" /><div><h3 className="text-sm font-semibold">{item.title}</h3><p className="mt-1 text-xs leading-5 text-slate-400">{item.text}</p></div></li>)}</ul></div></section>

        <section id="faqs" aria-labelledby="faqs-heading" className="scroll-mt-24 border-t border-slate-100 bg-[#FAF9F6] px-5 py-14 sm:px-8 sm:py-20"><div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16"><div><p className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-orange">A little clarity</p><h2 id="faqs-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">Before you get started.</h2><p className="mt-3 max-w-sm text-sm leading-6 text-slate-500">A few things to know about finding a teacher and joining TutorNear.</p></div><div className="space-y-3">{FAQS.map((faq) => <details key={faq.question} className="group rounded-2xl border border-slate-200 bg-white px-5 open:pb-5"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-sm font-semibold [&::-webkit-details-marker]:hidden">{faq.question}<FiChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden="true" /></summary><p className="pr-5 text-sm leading-6 text-slate-500">{faq.answer}</p></details>)}</div></div></section>
      </main>

      <footer className="bg-brand-navy px-5 pb-7 pt-12 text-slate-400 sm:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-9 sm:grid-cols-[1.5fr_1fr_1fr]">
            <div><Brand light /><p className="mt-4 max-w-xs text-sm leading-6">A place to discover verified teachers and take your next step in learning.</p></div>
            <div><h2 className="text-xs font-semibold uppercase tracking-wider text-white">Explore</h2><nav aria-label="Footer explore" className="mt-4 flex flex-col items-start gap-3 text-sm"><a href="#tutors" className="hover:text-white">Find teachers</a><a href="#how-it-works" className="hover:text-white">How it works</a><a href="#faqs" className="hover:text-white">Frequently asked questions</a></nav></div>
            <div><h2 className="text-xs font-semibold uppercase tracking-wider text-white">Your account</h2><nav aria-label="Footer account" className="mt-4 flex flex-col items-start gap-3 text-sm">{isLoggedIn ? <><Link href="/profile" className="hover:text-white">My profile</Link><Link href="/student" className="hover:text-white">Browse teachers</Link></> : <><Link href="/login" className="hover:text-white">Sign in</Link><Link href="/register?role=student" className="hover:text-white">Create a student account</Link><Link href="/register?role=teacher" className="hover:text-white">Join as a teacher</Link></>}</nav></div>
          </div>
          <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs"><p>© {new Date().getFullYear()} TutorNear. All rights reserved.</p><a href="#main-content" className="hover:text-white">Back to top ↑</a></div>
        </div>
      </footer>
    </div>
  );
}
