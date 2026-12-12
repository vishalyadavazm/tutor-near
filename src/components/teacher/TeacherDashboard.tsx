"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  FiArrowRight,
  FiCheck,
  FiEdit2,
  FiGrid,
  FiLogOut,
  FiMapPin,
  FiSearch,
  FiUser,
} from "react-icons/fi";
import { BsShieldCheck } from "react-icons/bs";
import AuthService from "@/services/auth.service";
import {
  BrowseTestSeriesLink,
  MyTestSeriesLink,
} from "@/components/test-series/TestLinks";
import TeacherTestSeries from "./TeacherTestSeries";
import mentorService, {
  type MentorProfileBasicUser,
  type MentorProfileRecord,
} from "@/services/mentor.service";
import { formatExperience, getInitials } from "@/utils/teacherDisplay";

function profileChecklist(profile: MentorProfileRecord | null) {
  return [
    { label: "Profile photo", done: !!profile?.profile_pic },
    {
      label: "Personal details",
      done: !!profile?.gender && !!profile?.date_of_birth,
    },
    { label: "About your teaching", done: !!profile?.about?.trim() },
    { label: "Expertise", done: !!profile?.expertise?.trim() },
    { label: "Courses", done: !!profile?.courses_can_teach?.length },
    {
      label: "Teaching experience",
      done: profile?.total_expierence_in_years != null,
    },
    { label: "Qualifications", done: !!profile?.highest_qualification?.length },
    {
      label: "Address details",
      done:
        !!profile?.temp_address?.trim() && !!profile?.permanent_address?.trim(),
    },
    {
      label: "City, state and country",
      done:
        !!profile?.city?.trim() &&
        !!profile?.state?.trim() &&
        !!profile?.country?.trim(),
    },
  ];
}

function Avatar({
  name,
  photo,
  large = false,
}: {
  name: string;
  photo?: string | null;
  large?: boolean;
}) {
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-gray-200 bg-brand-navy font-semibold text-white ${large ? "h-20 w-20 text-2xl" : "h-10 w-10 text-sm"}`}
    >
      {photo && photo !== failedPhoto ? (
        <img
          src={photo}
          alt=""
          onError={() => setFailedPhoto(photo)}
          className="h-full w-full object-cover"
        />
      ) : (
        getInitials(name)
      )}
    </span>
  );
}

export default function TeacherDashboard() {
  const [profile, setProfile] = useState<MentorProfileRecord | null>(null);
  const [basicUser, setBasicUser] = useState<MentorProfileBasicUser | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const result = await mentorService.getMyProfile();
        if (!cancelled) {
          setProfile(result.profile);
          setBasicUser(result.basicUser);
        }
      } catch (error) {
        if (!cancelled)
          setError(
            error instanceof Error
              ? error.message
              : "Unable to load your teacher profile.",
          );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [revision]);

  const user = profile?.user ?? basicUser;
  const name =
    [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
    user?.email ||
    "Teacher";
  const items = useMemo(() => profileChecklist(profile), [profile]);
  const completed = items.filter((item) => item.done).length;
  const percentage = Math.round((completed / items.length) * 100);
  const remaining = items.filter((item) => !item.done);
  const location = [profile?.city, profile?.state].filter(Boolean).join(", ");
  const navigation = [
    { href: "/dashboard", label: "Dashboard", icon: FiGrid },
    { href: "/profile", label: "My profile", icon: FiUser },
    { href: "/teachers", label: "Browse teachers", icon: FiSearch },
  ];
  const navStyle =
    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors";
  const linkStyle = `${navStyle} text-gray-600 hover:bg-white hover:text-brand-navy`;

  return (
    <div className="min-h-screen bg-[#F5F7FB] text-gray-900">
      <header className="sticky top-0 z-40 border-b border-gray-200 bg-white">
        <nav
          aria-label="Teacher account"
          className="mx-auto flex min-h-18 max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6"
        >
          <Link
            href="/dashboard"
            className="mr-auto flex items-center gap-2.5 text-lg font-bold text-brand-navy"
          >
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-navy text-white"
              aria-hidden="true"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
                <path d="M12 3 1 9l11 6 9-4.91V17h2V9L12 3ZM5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82Z" />
              </svg>
            </span>
            <span>
              Tutor<span className="text-brand-orange">Near</span>
            </span>
          </Link>
          <div className="hidden sm:block">
            <MyTestSeriesLink />
          </div>
          <Link
            href="/profile"
            aria-label="My profile"
            className="flex items-center gap-2 rounded-lg p-1 hover:bg-gray-50"
          >
            <Avatar name={name} photo={profile?.profile_pic} />
            <span className="hidden max-w-40 truncate text-sm font-medium text-brand-navy md:block">
              {name}
            </span>
          </Link>
          <button
            type="button"
            onClick={() => AuthService.logout()}
            className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 hover:border-red-200 hover:text-red-600"
          >
            <FiLogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Logout</span>
            <span className="sr-only sm:hidden">Logout</span>
          </button>
        </nav>
      </header>

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[224px_minmax(0,1fr)] lg:py-8">
        <aside
          aria-label="Teacher navigation"
          className="hidden self-start lg:sticky lg:top-26 lg:block"
        >
          <div className="mb-5 rounded-2xl border border-gray-200 bg-white p-5">
            <Avatar name={name} photo={profile?.profile_pic} />
            <p className="mt-3 truncate font-semibold text-brand-navy">
              {name}
            </p>
            <p className="mt-1 truncate text-xs text-gray-500">
              {profile?.expertise || "Teacher account"}
            </p>
            {!loading && !error && (
              <div className="mt-4 border-t border-gray-100 pt-4">
                <div className="mb-2 flex justify-between text-xs">
                  <span className="text-gray-500">Profile complete</span>
                  <span className="font-semibold text-brand-navy">
                    {percentage}%
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-gray-100">
                  <div
                    className="h-full rounded-full bg-brand-orange"
                    style={{ width: `${percentage}%` }}
                  />
                </div>
              </div>
            )}
          </div>
          <nav className="space-y-1">
            {navigation.slice(0, 2).map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={href === "/dashboard" ? "page" : undefined}
                className={
                  href === "/dashboard"
                    ? `${navStyle} bg-brand-navy text-white`
                    : linkStyle
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            ))}
            <MyTestSeriesLink sidebar />
            <BrowseTestSeriesLink sidebar />
            <Link href="/teachers" className={linkStyle}>
              <FiSearch className="h-4 w-4" />
              Browse teachers
            </Link>
          </nav>
        </aside>

        <main className="min-w-0 space-y-5">
          <nav
            aria-label="Teacher shortcuts"
            className="flex flex-wrap gap-2 lg:hidden"
          >
            <Link
              href="/profile"
              className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-600"
            >
              My profile
            </Link>
            <MyTestSeriesLink />
            <BrowseTestSeriesLink />
            <Link
              href="/teachers"
              className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-600"
            >
              Browse teachers
            </Link>
          </nav>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-orange">
                Teacher workspace
              </p>
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-brand-navy">
                {loading ? "Your dashboard" : `Welcome back, ${name}`}
              </h1>
              <p className="mt-2 text-sm text-gray-500">
                Manage your teaching profile and practice tests.
              </p>
            </div>
            <Link
              href="/profile"
              className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-navy hover:border-orange-200"
            >
              <FiEdit2 className="h-4 w-4" />
              Edit profile
            </Link>
          </div>

          {loading ? (
            <section
              role="status"
              aria-label="Loading teacher profile"
              className="space-y-3 rounded-2xl border border-gray-200 bg-white p-6"
            >
              <div className="h-5 w-48 animate-pulse rounded bg-gray-100" />
              <div className="h-4 w-72 max-w-full animate-pulse rounded bg-gray-100" />
              <p className="text-sm text-gray-500">
                Loading your teacher profile…
              </p>
            </section>
          ) : error ? (
            <section
              role="alert"
              className="rounded-2xl border border-red-100 bg-red-50 p-5 text-sm text-red-700"
            >
              <p>{error}</p>
              <button
                type="button"
                className="mt-3 font-semibold underline"
                onClick={() => setRevision((value) => value + 1)}
              >
                Try again
              </button>
            </section>
          ) : (
            <>
              <section
                aria-label="Teacher profile summary"
                className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-start gap-4">
                  <Avatar name={name} photo={profile?.profile_pic} large />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-brand-navy">
                        {name}
                      </h2>
                      {profile && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${profile.is_verified ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"}`}
                        >
                          <BsShieldCheck className="h-3.5 w-3.5" />
                          {profile.is_verified ? "Verified" : "Not verified"}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-gray-600">
                      {profile?.expertise ||
                        "Complete your profile to introduce yourself to students."}
                    </p>
                    {location && (
                      <p className="mt-2 flex items-center gap-1.5 text-xs text-gray-500">
                        <FiMapPin className="h-3.5 w-3.5" />
                        {location}
                      </p>
                    )}
                  </div>
                  {profile && (
                    <span
                      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ${profile.is_available === false ? "bg-gray-100 text-gray-600" : "bg-green-50 text-green-700"}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${profile.is_available === false ? "bg-gray-400" : "bg-green-500"}`}
                      />
                      {profile.is_available === false
                        ? "Currently unavailable"
                        : "Available to teach"}
                    </span>
                  )}
                </div>
                {profile?.about && (
                  <p className="mt-4 line-clamp-3 border-t border-gray-100 pt-4 text-sm leading-6 text-gray-500">
                    {profile.about}
                  </p>
                )}
              </section>
            </>
          )}

          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(280px,1fr)]">
            <div className="space-y-5">
              {!loading && !error && (
                <section
                  aria-labelledby="profile-completion-title"
                  className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2
                        id="profile-completion-title"
                        className="font-semibold text-brand-navy"
                      >
                        {percentage === 100
                          ? "Your profile is complete"
                          : "Complete your profile"}
                      </h2>
                      <p className="mt-1 text-sm text-gray-500">
                        {completed} of {items.length} sections complete
                      </p>
                    </div>
                    <span className="text-lg font-semibold text-brand-navy">
                      {percentage}%
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Profile completion"
                    aria-valuenow={percentage}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="my-4 h-2 overflow-hidden rounded-full bg-gray-100"
                  >
                    <div
                      className="h-full rounded-full bg-brand-orange"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                  {remaining.length > 0 ? (
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {remaining.map((item) => (
                        <li key={item.label}>
                          <Link
                            href="/profile"
                            className="flex items-center justify-between gap-2 rounded-lg border border-gray-100 px-3 py-2.5 text-xs text-gray-600 hover:border-orange-200 hover:text-brand-orange"
                          >
                            {item.label}
                            <FiArrowRight className="h-3.5 w-3.5 shrink-0" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="flex items-start gap-2 text-sm leading-6 text-gray-500">
                      <FiCheck className="mt-1 h-4 w-4 shrink-0 text-green-600" />
                      Your teaching details are ready. Keep them current so
                      students can find the right fit.
                    </p>
                  )}
                  <details className="mt-4 border-t border-gray-100 pt-4">
                    <summary className="cursor-pointer text-xs font-medium text-gray-500">
                      View profile checklist
                    </summary>
                    <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                      {items.map((item) => (
                        <li
                          key={item.label}
                          className="flex items-center gap-2 text-xs text-gray-600"
                        >
                          <FiCheck
                            className={`h-3.5 w-3.5 shrink-0 ${item.done ? "text-green-600" : "text-gray-300"}`}
                          />
                          {item.label}
                        </li>
                      ))}
                    </ul>
                  </details>
                  <Link
                    href="/profile"
                    className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-brand-orange hover:underline"
                  >
                    {percentage === 100
                      ? "Update profile"
                      : "Continue profile setup"}
                    <FiArrowRight className="h-4 w-4" />
                  </Link>
                </section>
              )}

              {!loading && !error && profile && (
                <section
                  aria-labelledby="teaching-details-title"
                  className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6"
                >
                  <h2
                    id="teaching-details-title"
                    className="font-semibold text-brand-navy"
                  >
                    Teaching details
                  </h2>
                  <dl className="mt-4 grid gap-5 sm:grid-cols-2">
                    <div>
                      <dt className="text-xs text-gray-500">Experience</dt>
                      <dd className="mt-1 text-sm font-medium text-brand-navy">
                        {formatExperience(profile.total_expierence_in_years)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-gray-500">Teaching modes</dt>
                      <dd className="mt-1 text-sm font-medium text-brand-navy">
                        {profile.teaching_modes
                          ?.map((mode) => mode.name)
                          .join(", ") || "Not added"}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-5 border-t border-gray-100 pt-4">
                    <p className="mb-2 text-xs text-gray-500">
                      Courses you teach
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {profile.courses_can_teach.length ? (
                        profile.courses_can_teach.map((course) => (
                          <span
                            key={course.id}
                            className="rounded-lg bg-gray-50 px-2.5 py-1.5 text-xs text-gray-600"
                          >
                            {course.name}
                          </span>
                        ))
                      ) : (
                        <span className="text-sm text-gray-500">
                          No courses added yet.
                        </span>
                      )}
                    </div>
                  </div>
                </section>
              )}
            </div>
            <div className="space-y-5">
              <TeacherTestSeries compact />
              <section className="rounded-2xl border border-gray-200 bg-white p-5">
                <h2 className="font-semibold text-brand-navy">
                  Keep your profile current
                </h2>
                <ul className="mt-3 space-y-3 text-sm leading-6 text-gray-500">
                  <li>
                    Check that your courses and teaching modes reflect what you
                    offer.
                  </li>
                  <li>
                    Update your availability whenever your schedule changes.
                  </li>
                </ul>
                <Link
                  href="/profile"
                  className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-brand-orange hover:underline"
                >
                  Manage profile
                  <FiArrowRight className="h-3.5 w-3.5" />
                </Link>
              </section>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
