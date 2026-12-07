"use client";

import { notifySuccess } from "@/lib/notifications";

import Select from "@/components/ui/Select";

import React, { useState, useMemo, useEffect, useId, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import BackLink from "@/components/common/BackLink";
import {
  AiOutlineSearch,
  AiOutlineEnvironment,
  AiOutlineClose,
  AiOutlineFilter,
  AiOutlineMessage,
  AiOutlineUnorderedList,
  AiOutlineAppstore,
} from "react-icons/ai";
import {
  BsHeart,
  BsHeartFill,
  BsShieldCheck,
  BsFunnel,
  BsStarFill,
} from "react-icons/bs";
import { FiChevronDown } from "react-icons/fi";
import { MdOutlineWork } from "react-icons/md";
import AuthService from "@/services/auth.service";
import { TestSeriesLink } from "@/components/test-series/TestLinks";
import { StudentTestSeriesEntry } from "@/components/test-series/StudentTests";
import ContactModal from "@/components/shared/ContactModal";
import TeacherEnquiryButton from "@/components/shared/TeacherEnquiryButton";
import JobPostSlider from "@/components/student/JobPostSlider";
import mentorService, { CourseOption } from "@/services/mentor.service";
import useMentorDirectory from "@/components/student/useMentorDirectory";
import {
  MENTOR_EXPERIENCE_BUCKETS,
  MENTOR_SEARCH_FIELDS,
  MENTOR_LOCATION_FIELDS,
  type MentorLocationField,
  type MentorSearchField,
  type MentorSort,
} from "@/lib/mentor-directory";
import studentService, { StudentPost, StudentProfileRecord, StudentProfileBasicUser } from "@/services/student.service";
import {
  DisplayTeacher,
  formatExperience,
  getInitials,
  toDisplayTeacherFromDirectory,
} from "@/utils/teacherDisplay";
import { getIsTeacherSnapshot, subscribeToRoleChanges } from "@/utils/auth";

const NAVY = "#15213D";
const ORANGE = "#E8621A";
const ORANGE_BG = "#FFF3EC";
const ORANGE_BORDER = "#F8C9A8";

function computeStudentCompletion(p: StudentProfileRecord | null): number {
  if (!p) return 0;
  const items = [
    !!p.profile_pic,
    !!p.gender,
    p.about.trim().length > 30,
    !!p.standard,
    !!p.temp_address?.trim() && !!p.permanent_address?.trim(),
    !!p.city?.trim() && !!p.state?.trim() && !!p.country?.trim(),
  ];
  return Math.round((items.filter(Boolean).length / items.length) * 100);
}

/* ─── Sub-components ────────────────────────────── */

function FilterSection({
  title,
  children,
  defaultOpen = true,
}: {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const contentId = useId();
  return (
    <div className="border-b border-gray-100 py-4">
      <button
        className="flex items-center justify-between w-full text-sm font-semibold text-gray-800 mb-3 group"
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen((o) => !o)}
      >
        {title}
        <FiChevronDown
          className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${open ? "rotate-180" : ""} group-hover:text-gray-600`}
        />
      </button>
      <div id={contentId} hidden={!open} className="animate-fade-in-up">{children}</div>
    </div>
  );
}

function CheckboxFilter({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex items-center gap-2.5 cursor-pointer py-1 group">
      <input type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" />
      <span
        aria-hidden="true"
        className="w-4 h-4 rounded border-2 flex items-center justify-center shrink-0 transition-all duration-200 group-hover:scale-110 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#E8621A]"
        style={checked ? { background: ORANGE, borderColor: ORANGE } : { borderColor: "#D1D5DB" }}
      >
        {checked && (
          <svg className="w-2.5 h-2.5 text-white animate-pop-in" fill="currentColor" viewBox="0 0 12 12">
            <path d="M10 3L5 8.5 2 5.5" stroke="white" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      <span className="text-sm text-gray-600 group-hover:text-gray-900 transition-colors">{label}</span>
    </label>
  );
}

function ExperienceFilter({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const groupName = useId();
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="sr-only">Tutor experience</legend>
      {MENTOR_EXPERIENCE_BUCKETS.map((bucket) => (
        <label key={bucket.label} className="flex items-center gap-2.5 cursor-pointer py-1">
          <input
            type="radio"
            name={groupName}
            value={bucket.label}
            checked={value === bucket.label}
            onChange={() => onChange(bucket.label)}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className="w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#E8621A]"
            style={{ borderColor: value === bucket.label ? ORANGE : "#D1D5DB" }}
          >
            {value === bucket.label && <span className="w-2 h-2 rounded-full" style={{ background: ORANGE }} />}
          </span>
          <span className="text-sm text-gray-600">{bucket.label}</span>
        </label>
      ))}
      {value && (
        <button
          type="button"
          aria-label="Clear experience filter"
          onClick={(event) => {
            onChange("");
            event.currentTarget.closest("fieldset")?.querySelector<HTMLInputElement>("input")?.focus();
          }}
          className="mt-1 w-fit rounded text-left text-xs hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8621A]"
          style={{ color: ORANGE }}
        >
          Clear
        </button>
      )}
    </fieldset>
  );
}

function StarRating({ rating, reviewCount }: { rating: number | null; reviewCount: number }) {
  if (rating === null) {
    return (
      <span className="text-xs text-gray-400 bg-gray-50 border border-gray-100 px-2 py-0.5 rounded-full">
        No reviews yet
      </span>
    );
  }
  return (
    <div className="flex items-center gap-1 bg-amber-50 border border-amber-100 px-2 py-0.5 rounded-full">
      <BsStarFill className="w-3 h-3 text-amber-400 shrink-0" />
      <span className="text-xs font-bold text-gray-800">{rating.toFixed(1)}</span>
      <span className="text-xs text-gray-400">({reviewCount})</span>
    </div>
  );
}

function Avatar({
  t,
  sizeClass,
  textSizeClass,
}: {
  t: Pick<DisplayTeacher, "photoUrl" | "initials" | "bg" | "color" | "name">;
  sizeClass: string;
  textSizeClass: string;
}) {
  const [loaded, setLoaded] = useState(false);
  const [broken, setBroken] = useState(false);

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-xl ring-1 ring-gray-100 transition-transform duration-200 group-hover:scale-105 ${sizeClass}`}
    >
      <div
        className={`absolute inset-0 flex items-center justify-center font-bold ${textSizeClass}`}
        style={{ background: t.bg, color: t.color }}
      >
        {t.initials}
      </div>
      {t.photoUrl && !broken && (
        <img
          src={t.photoUrl}
          alt={t.name}
          onLoad={() => setLoaded(true)}
          onError={() => setBroken(true)}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${loaded ? "opacity-100" : "opacity-0"}`}
        />
      )}
    </div>
  );
}

function TeacherCard({
  t,
  liking,
  onToggleLike,
  onContact,
  index = 0,
}: {
  t: DisplayTeacher;
  liking: boolean;
  onToggleLike: () => void;
  onContact: () => void;
  index?: number;
}) {
  return (
    <div
      className="group relative flex flex-col h-full bg-white border border-gray-100 rounded-xl p-4 hover:border-orange-200 hover:shadow-md transition-all duration-150 animate-fade-in-up"
      style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
    >
      {/* Save button — floating top-right */}
      <button
        onClick={onToggleLike}
        disabled={liking}
        aria-label={t.isLiked ? "Unlike tutor" : "Like tutor"}
        className="absolute top-3 right-3 z-10 w-7 h-7 rounded-full bg-white border border-gray-200 flex items-center justify-center text-gray-400 shadow-sm hover:border-red-200 hover:text-red-500 hover:scale-110 active:scale-90 transition-all disabled:opacity-50"
      >
        {t.isLiked ? (
          <BsHeartFill className="w-3 h-3 text-red-500 animate-heart-pop" />
        ) : (
          <BsHeart className="w-3 h-3" />
        )}
      </button>

      {/* Header: avatar + name */}
      <div className="flex items-start gap-3 pr-8">
        <Avatar t={t} sizeClass="w-11 h-11" textSizeClass="text-sm" />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <Link
              href={`/teacher/${t.id}`}
              className="text-sm font-semibold truncate hover:underline group-hover:text-[#E8621A] transition-colors"
              style={{ color: NAVY }}
              title={t.name}
            >
              {t.name}
            </Link>
            {t.verified && (
              <BsShieldCheck className="w-3.5 h-3.5 text-green-500 shrink-0" title="Verified tutor" />
            )}
          </div>
          <span className="text-xs text-gray-500 truncate block mt-0.5">
            {t.expertise || "Tutor"}
          </span>
        </div>
      </div>

      {/* Rating + experience */}
      <div className="flex items-center flex-wrap gap-1.5 mt-3">
        <StarRating rating={t.rating} reviewCount={t.reviewCount} />
        <span className="flex items-center gap-1 text-[11px] text-gray-500">
          <MdOutlineWork className="w-3 h-3 shrink-0 text-gray-400" />
          {formatExperience(t.experienceYears)}
        </span>
      </div>

      {/* Location */}
      <div className="flex items-center gap-1 text-xs text-gray-500 mt-1.5">
        <AiOutlineEnvironment className="w-3.5 h-3.5 shrink-0 text-gray-400" />
        <span className="truncate">
          {[t.city, t.state, t.country].filter(Boolean).join(", ") || "Location not specified"}
        </span>
      </div>

      {/* About */}
      {t.about && (
        <p className="text-xs text-gray-500 mt-2 line-clamp-1 leading-relaxed">{t.about}</p>
      )}

      {/* Skills / courses */}
      {t.courses.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2.5">
          {t.courses.slice(0, 2).map((c) => (
            <span
              key={c}
              className="text-[11px] font-medium bg-gray-50 text-gray-600 px-2 py-0.5 rounded-full border border-gray-100"
            >
              {c}
            </span>
          ))}
          {t.courses.length > 2 && (
            <span className="text-[11px] font-medium text-gray-400 px-1 py-0.5">
              +{t.courses.length - 2} more
            </span>
          )}
        </div>
      )}

      {/* CTAs — pinned to bottom so cards of different heights line up */}
      <div className="flex items-center gap-2 mt-auto pt-3">
        <Link
          href={`/teacher/${t.id}`}
          className="flex-1 text-center px-2 py-1.5 text-xs font-semibold rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 transition-all"
        >
          View Profile
        </Link>
        <TeacherEnquiryButton
          isAvailable={t.isAvailable}
          onClick={onContact}
          className="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 text-xs font-semibold rounded-lg text-white shadow-sm transition-all hover:opacity-90 hover:shadow-md"
          style={{ background: ORANGE }}
        >
          <AiOutlineMessage className="w-3.5 h-3.5" />
          Contact
        </TeacherEnquiryButton>
      </div>
    </div>
  );
}

function TeacherListItem({
  t,
  liking,
  onToggleLike,
  onContact,
  index = 0,
}: {
  t: DisplayTeacher;
  liking: boolean;
  onToggleLike: () => void;
  onContact: () => void;
  index?: number;
}) {
  return (
    <div
      className="group bg-white border border-gray-100 rounded-2xl p-5 hover:border-orange-200 hover:shadow-md transition-all duration-150 animate-fade-in-up"
      style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
    >
      <div className="grid grid-cols-[56px_minmax(0,1fr)] items-start gap-4 sm:flex">
        <Avatar t={t} sizeClass="w-14 h-14" textSizeClass="text-lg" />

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Link
              href={`/teacher/${t.id}`}
              className="text-base font-semibold truncate min-w-0 max-w-full sm:max-w-70 hover:underline group-hover:text-[#E8621A] transition-colors"
              style={{ color: NAVY }}
              title={t.name}
            >
              {t.name}
            </Link>
            {t.verified && (
              <BsShieldCheck className="w-4 h-4 text-green-500 shrink-0" title="Verified tutor" />
            )}
          </div>
          <div className="text-sm text-gray-500 mt-0.5">{t.expertise || "Tutor"}</div>

          <div className="flex items-center flex-wrap gap-x-3 gap-y-1 mt-2">
            <StarRating rating={t.rating} reviewCount={t.reviewCount} />
            <span className="flex min-w-0 max-w-full items-center gap-1 text-xs text-gray-500">
              <MdOutlineWork className="w-3.5 h-3.5 shrink-0 text-gray-400" />
              {formatExperience(t.experienceYears)}
            </span>
            <span className="flex min-w-0 max-w-full items-center gap-1 text-xs text-gray-500">
              <AiOutlineEnvironment className="w-3.5 h-3.5 shrink-0 text-gray-400" />
              <span className="truncate max-w-full sm:max-w-55">
                {[t.city, t.state, t.country].filter(Boolean).join(", ") || "Location not specified"}
              </span>
            </span>
          </div>

          {t.about && (
            <p className="text-[13px] text-gray-500 mt-2.5 line-clamp-2 leading-relaxed">{t.about}</p>
          )}

          {t.courses.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {t.courses.slice(0, 4).map((c) => (
                <span
                  key={c}
                  className="text-[11px] font-medium bg-gray-50 text-gray-600 px-2 py-0.5 rounded-full border border-gray-100"
                >
                  {c}
                </span>
              ))}
              {t.courses.length > 4 && (
                <span className="text-[11px] font-medium text-gray-400 px-1 py-0.5">
                  +{t.courses.length - 4} more
                </span>
              )}
            </div>
          )}
        </div>

        {/* Actions below the details on mobile, stacked on the right on desktop. */}
        <div className="col-span-2 flex items-center gap-2 sm:w-32 sm:shrink-0 sm:flex-col sm:items-end">
          <button
            onClick={onToggleLike}
            disabled={liking}
            aria-label={t.isLiked ? "Unlike tutor" : "Like tutor"}
            className="h-10 w-10 shrink-0 rounded-full sm:h-8 sm:w-8 bg-white border border-gray-200 flex items-center justify-center text-gray-400 hover:border-red-200 hover:text-red-500 hover:scale-110 active:scale-90 transition-all disabled:opacity-50"
          >
            {t.isLiked ? (
              <BsHeartFill className="w-3.5 h-3.5 text-red-500 animate-heart-pop" />
            ) : (
              <BsHeart className="w-3.5 h-3.5" />
            )}
          </button>
          <TeacherEnquiryButton
            isAvailable={t.isAvailable}
            onClick={onContact}
            className="flex min-h-10 flex-1 items-center justify-center gap-1.5 px-3 py-1.5 sm:min-h-0 sm:w-full sm:flex-none text-xs font-semibold rounded-lg text-white shadow-sm transition-all hover:opacity-90 hover:shadow-md"
            style={{ background: ORANGE }}
          >
            <AiOutlineMessage className="w-3.5 h-3.5" />
            Contact
          </TeacherEnquiryButton>
          <Link
            href={`/teacher/${t.id}`}
            className="inline-flex min-h-10 flex-1 items-center justify-center text-center px-3 py-1.5 sm:min-h-0 sm:w-full sm:flex-none text-xs font-semibold rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 transition-all"
          >
            View Profile
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ─── Main component ─────────────────────────────── */
export default function StudentHome({
  showTeacherDashboardBack = false,
  initialSearch = "",
  initialCity = "",
}: {
  showTeacherDashboardBack?: boolean;
  initialSearch?: string;
  initialCity?: string;
}) {
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [coursesError, setCoursesError] = useState<string | null>(null);
  const [coursesRetryCount, setCoursesRetryCount] = useState(0);
  const [posts, setPosts] = useState<StudentPost[]>([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [postsError, setPostsError] = useState<string | null>(null);
  const [postsRetryCount, setPostsRetryCount] = useState(0);
  const [searchText, setSearchText] = useState(initialSearch);
  const [searchField, setSearchField] = useState<MentorSearchField>("course");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [cityFilter, setCityFilter] = useState(initialCity);
  const [locationField, setLocationField] = useState<MentorLocationField>("city");
  const [courseFilters, setCourseFilters] = useState<string[]>([]);
  const [expBucket, setExpBucket] = useState("");
  const [sortBy, setSortBy] = useState<MentorSort>("relevant");
  const {
    profiles, loading, error: loadError, moreRecords, page, setPage, refresh,
  } = useMentorDirectory({
    searchField,
    searchText,
    city: cityFilter,
    locationField,
    courses: courseFilters,
    experience: expBucket,
    sort: sortBy,
  });
  const [likingId, setLikingId] = useState<number | null>(null);
  const [likeError, setLikeError] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const mobileFiltersId = useId();
  const mobileFiltersRef = useRef<HTMLDivElement>(null);
  const [contactTeacher, setContactTeacher] = useState<DisplayTeacher | null>(null);
  const [myProfile, setMyProfile] = useState<StudentProfileRecord | null>(null);
  const [basicUser, setBasicUser] = useState<StudentProfileBasicUser | null>(null);
  const [myProfileLoading, setMyProfileLoading] = useState(true);
  const [profileImageFailed, setProfileImageFailed] = useState(false);
  const isTeacher = useSyncExternalStore(
    subscribeToRoleChanges,
    getIsTeacherSnapshot,
    () => false,
  );
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [bannerDismissed, setBannerDismissed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      setCoursesLoading(true);
      setCoursesError(null);
      try {
        const result = await mentorService.getDirectoryCourses(controller.signal);
        if (!controller.signal.aborted) setCourses(result);
      } catch {
        if (!controller.signal.aborted) setCoursesError("Couldn't load courses.");
      } finally {
        if (!controller.signal.aborted) setCoursesLoading(false);
      }
    })();
    return () => controller.abort();
  }, [coursesRetryCount]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      setPostsLoading(true);
      setPostsError(null);
      try {
        const postsRes = await studentService.getPosts();
        if (!cancelled) setPosts(postsRes);
      } catch {
        if (!cancelled) setPostsError("Couldn't load announcements. Please try again.");
      } finally {
        if (!cancelled) setPostsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [postsRetryCount]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const account = await studentService.getMyProfile();
        if (!cancelled) {
          setMyProfile(account.profile);
          setBasicUser(account.basicUser);
        }
      } catch {
        if (!cancelled) {
          setMyProfile(null);
          setBasicUser(null);
        }
      } finally {
        if (!cancelled) setMyProfileLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const results = useMemo(
    () => profiles.map(toDisplayTeacherFromDirectory).filter((t): t is DisplayTeacher => t !== null),
    [profiles],
  );

  const sortedPosts = useMemo(
    () =>
      [...posts].sort((a, b) => {
        const dateDifference = Date.parse(b.created_t) - Date.parse(a.created_t);
        return Number.isFinite(dateDifference) && dateDifference !== 0
          ? dateDifference
          : b.id - a.id;
      }),
    [posts],
  );
  function toggleCourse(c: string) {
    setCourseFilters((prev) =>
      prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c],
    );
  }
  async function handleToggleLike(id: number, isLiked: boolean) {
    setLikingId(id);
    setLikeError(null);
    try {
      await mentorService.toggleLike(id, isLiked);
      refresh();
      notifySuccess(isLiked ? "Like removed." : "Tutor liked.", "tutor-like");
    } catch {
      setLikeError("Couldn't update like. Please try again.");
    } finally {
      setLikingId(null);
    }

  }

  useEffect(() => {
    if (!mobileFiltersOpen) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const drawer = mobileFiltersRef.current;
    document.body.style.overflow = "hidden";
    drawer?.querySelector<HTMLButtonElement>("button")?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileFiltersOpen(false);
        return;
      }
      if (event.key !== "Tab" || !drawer) return;
      const controls = Array.from(drawer.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex="0"]',
      )).filter((control) => control.getClientRects().length > 0);
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) setMobileFiltersOpen(false); };
    document.addEventListener("keydown", handleKeyDown);
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      desktop.removeEventListener("change", closeOnDesktop);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [mobileFiltersOpen]);

  function clearFilters() {
    setCourseFilters([]);
    setExpBucket("");
    setCityFilter("");
  }

  function clearSearchAndFilters() {
    setSearchText("");
    clearFilters();
    searchInputRef.current?.focus();
  }

  const activeFilterCount =
    courseFilters.length +
    (expBucket ? 1 : 0) +
    (cityFilter.trim() ? 1 : 0);

  const filterPanel = (
    <div className="flex flex-col">
      {/* Filter header */}
      <div className="flex items-center justify-between mb-1 pb-3 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <BsFunnel className="w-4 h-4 text-gray-500" />
          <span className="text-sm font-semibold text-gray-800">Filters</span>
          {activeFilterCount > 0 && (
            <span
              className="text-xs font-bold px-1.5 py-0.5 rounded-full text-white"
              style={{ background: ORANGE }}
            >
              {activeFilterCount}
            </span>
          )}
        </div>
        {activeFilterCount > 0 && (
          <button
            onClick={clearFilters}
            className="text-xs font-medium hover:underline"
            style={{ color: ORANGE }}
          >
            Clear all
          </button>
        )}
      </div>

      {/* Course */}
      <FilterSection title="Courses">
        <div className="flex flex-col">
          <p className="mb-2 text-xs text-gray-400">Match all selected courses</p>
          {coursesLoading ? (
            <p className="text-xs text-gray-400">Loading courses…</p>
          ) : coursesError ? (
            <div role="alert" className="text-xs text-red-600">
              {coursesError}{" "}
              <button type="button" className="underline" onClick={() => setCoursesRetryCount((value) => value + 1)}>Try again</button>
            </div>
          ) : courses.length === 0 && (
            <p className="text-xs text-gray-400">No courses available</p>
          )}
          {courses.map((c) => (
            <CheckboxFilter
              key={c.id}
              label={c.name}
              checked={courseFilters.includes(c.name)}
              onChange={() => toggleCourse(c.name)}
            />
          ))}
        </div>
      </FilterSection>

      {/* City */}
      <FilterSection title="Location">
        <Select aria-label="Location search field" value={locationField} onValueChange={(value) => setLocationField(value as MentorLocationField)} options={MENTOR_LOCATION_FIELDS} compact className="mb-2 w-full" />
        <input
          type="search"
          aria-label={`Filter tutors by ${locationField}`}
          value={cityFilter}
          onChange={(event) => setCityFilter(event.target.value)}
          placeholder={locationField === "state" ? "Search any state..." : "Search any city..."}
          className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-orange-400"
        />
      </FilterSection>

      {/* Experience */}
      <FilterSection title="Experience">
        <ExperienceFilter value={expBucket} onChange={setExpBucket} />
      </FilterSection>

    </div>
  );

  const studentCompletionPct = computeStudentCompletion(myProfile);
  const studentUser = myProfile?.user ?? basicUser;
  const studentName =
    [studentUser?.first_name, studentUser?.last_name].filter(Boolean).join(" ").trim() ||
    (studentUser && "name" in studentUser ? studentUser.name : "") ||
    studentUser?.email ||
    "Student";
  const studentInitials = getInitials(studentName);
  const profileBanner =
    !myProfileLoading && !bannerDismissed && studentCompletionPct < 100 ? (
      <div
        className="border rounded-2xl overflow-hidden animate-fade-in-up"
        style={{ borderColor: ORANGE_BORDER }}
      >
        <div className="flex items-start justify-between gap-2 px-4 py-4" style={{ background: ORANGE_BG }}>
          <div className="min-w-0">
            <div className="text-sm font-semibold" style={{ color: NAVY }}>
              Complete your profile
            </div>
            <div className="text-xs text-gray-500 mt-0.5">
              Add your class and qualification
            </div>
            <div className="w-full h-1.5 bg-orange-100 rounded-full mt-2.5 overflow-hidden">
              <div
                className="h-1.5 rounded-full transition-all duration-700 ease-out"
                style={{ width: `${studentCompletionPct}%`, background: ORANGE }}
              />
            </div>
            <Link
              href="/profile"
              className="text-xs font-semibold mt-2 inline-block hover:underline"
              style={{ color: ORANGE }}
            >
              Finish setup →
            </Link>
          </div>
          <button
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss"
            className="text-gray-400 hover:text-gray-600 shrink-0"
          >
            <AiOutlineClose className="w-4 h-4" />
          </button>
        </div>
      </div>
    ) : null;

  const ct = contactTeacher;

  return (
    <div className="min-h-screen bg-gray-50 font-sans">

      {/* ── Topbar ── */}
      <nav className="bg-white border-b border-gray-100 sticky top-0 z-50">
        <div className="mx-auto flex min-h-16 max-w-[1400px] items-center gap-2 px-3 py-2 sm:h-16 sm:gap-4 sm:px-5 sm:py-0">
          {/* Logo */}
          <Link href="/student" className="flex items-center gap-2 shrink-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shadow-sm"
              style={{ background: NAVY }}
            >
              <svg className="w-4 h-4" fill="white" viewBox="0 0 24 24">
                <path d="M12 3L1 9l11 6 9-4.91V17h2V9L12 3zM5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82z" />
              </svg>
            </div>
            <span className="hidden min-w-[74px] sm:flex sm:flex-col sm:leading-tight">
              <span className="text-sm font-semibold">
                <span style={{ color: NAVY }}>Tutor</span>
                <span style={{ color: ORANGE }}>Near</span>
              </span>
              <span className="text-[9px] font-medium uppercase tracking-[0.08em] text-gray-400">
                Verified tutors
              </span>
            </span>
          </Link>

          {/* Inline search */}
          <div className="flex min-w-[96px] flex-1 flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 transition-colors hover:border-orange-300 focus-within:border-orange-400 sm:min-w-0 sm:flex-nowrap">
            <Select
              aria-label="Tutor search field"
              value={searchField}
              onValueChange={(value) => setSearchField(value as MentorSearchField)}
              options={MENTOR_SEARCH_FIELDS}
              variant="plain"
              className="w-full shrink-0 text-xs sm:w-32"
            />
            <AiOutlineSearch className="w-4 h-4 text-gray-400 shrink-0" />
            <input
              ref={searchInputRef}
              type="search"
              aria-label="Search tutors"
              maxLength={100}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={MENTOR_SEARCH_FIELDS.find((field) => field.value === searchField)?.placeholder}
              className="min-w-0 flex-1 bg-transparent outline-none text-sm text-gray-900 placeholder:text-gray-400"
            />
            {searchText && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchText("");
                  searchInputRef.current?.focus();
                }}
                className="rounded text-gray-400 hover:text-gray-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8621A]"
              >
                <AiOutlineClose className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Location search; also available in the filter panel on smaller screens. */}
          <div className="hidden shrink-0 items-center gap-1 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-600 transition-colors hover:border-orange-300 lg:flex">
            <AiOutlineEnvironment className="w-4 h-4 text-sky-700 shrink-0" />
            <Select aria-label="Search location by" value={locationField} onValueChange={(value) => setLocationField(value as MentorLocationField)} options={MENTOR_LOCATION_FIELDS} variant="plain" className="w-20 shrink-0" />
            <input
              type="search"
              aria-label={`Search tutors by ${locationField}`}
              value={cityFilter}
              onChange={(event) => setCityFilter(event.target.value)}
              placeholder={MENTOR_LOCATION_FIELDS.find((field) => field.value === locationField)?.placeholder}
              className="w-24 bg-transparent text-sm outline-none sm:w-32"
            />
          </div>

          {/* Right */}
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <TestSeriesLink />
            <Link href="/student/enquiries" aria-label="My enquiries" title="My enquiries" className="flex h-9 w-9 items-center justify-center rounded-xl border border-gray-200 text-gray-500 transition-colors hover:bg-gray-50">
              <AiOutlineMessage className="h-4.5 w-4.5" />
            </Link>
            <Link
              href="/profile"
              className="flex min-w-0 items-center gap-2 rounded-full border border-gray-200 bg-white py-1 pl-1 pr-2 transition-colors hover:border-orange-200 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8621A] focus-visible:ring-offset-2"
              title="My Profile"
              aria-label={`My profile: ${studentName}`}
            >
              <span
                className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold text-white ring-1 ring-black/5"
                style={{ background: NAVY }}
              >
                {studentInitials}
                {myProfile?.profile_pic && !profileImageFailed && (
                  <img
                    src={myProfile.profile_pic}
                    alt=""
                    onError={() => setProfileImageFailed(true)}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                )}
              </span>
              <span className="hidden max-w-[140px] truncate text-sm font-semibold text-[#15213D] sm:inline">
                {myProfileLoading ? "Loading…" : studentName}
              </span>
            </Link>
            <button
              onClick={() => AuthService.logout()}
              className="rounded-xl border border-gray-200 bg-white px-2.5 py-2 text-xs font-medium text-gray-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2 sm:px-3"
            >
              Logout
            </button>
          </div>
        </div>
      </nav>

      {(isTeacher || showTeacherDashboardBack) && (
        <div className="mx-auto max-w-[1400px] px-5 pt-3">
          <BackLink href="/dashboard">Dashboard</BackLink>
        </div>
      )}

      <section aria-label="Job posts" className="mx-auto w-full max-w-[1400px] px-5 pt-4">
        {postsLoading || postsError || posts.length > 0 ? (
          postsLoading ? (
            <div className="h-[160px] animate-shimmer rounded-2xl" />
          ) : postsError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              <span>{postsError}</span>
              <button
                onClick={() => setPostsRetryCount((count) => count + 1)}
                className="font-semibold underline underline-offset-2"
              >
                Retry
              </button>
            </div>
          ) : (
            <JobPostSlider posts={sortedPosts} compact />
          )
        ) : (
          <div className="rounded-2xl border border-dashed border-gray-200 bg-white px-4 py-4 text-center text-sm text-gray-500">
            No job posts yet. Create the first one.
          </div>
        )}
      </section>

      <StudentTestSeriesEntry />

      {/* ── Hero search bar ── */}
      <div className="border-b border-gray-100 bg-white">
        <div className="max-w-[1400px] mx-auto px-5 py-5">
          <div className="flex items-center justify-between flex-wrap gap-3 animate-fade-in-up">
            <div>
              <h1 className="text-lg font-bold" style={{ color: NAVY }}>
                Find your perfect tutor{" "}
                <span className="text-sm font-normal text-gray-500">
                  {loading ? "· Searching…" : `· ${results.length} tutor${results.length === 1 ? "" : "s"} on this page`}
                </span>
              </h1>
              <p className="text-sm text-gray-500 mt-0.5">
                {cityFilter.trim() ? `${locationField === "state" ? "State" : "City"}: ${cityFilter.trim()}` : locationField === "state" ? "All states" : "All cities"}
                {courseFilters.length > 0 ? ` · ${courseFilters.join(", ")}` : ""}
              </p>
            </div>
            <div className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:w-auto sm:flex-wrap sm:gap-3">
              {/* Mobile filter button */}
              <button
                type="button"
                aria-expanded={mobileFiltersOpen}
                aria-controls={mobileFiltersId}
                onClick={() => setMobileFiltersOpen((o) => !o)}
                className="flex w-fit items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 lg:hidden transition-all"
              >
                <AiOutlineFilter className="w-4 h-4" />
                Filters
                {activeFilterCount > 0 && (
                  <span
                    className="w-4 h-4 text-[10px] font-bold rounded-full text-white flex items-center justify-center"
                    style={{ background: ORANGE }}
                  >
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {/* Sort */}
              <div className="col-span-2 row-start-2 flex min-w-0 items-center gap-2">
                <span className="text-sm text-gray-500 hidden sm:block">Sort by:</span>
                <Select
                  aria-label="Sort tutors"
                  value={sortBy}
                  onValueChange={(value) => setSortBy(value as MentorSort)}
                  options={[
                    { value: "relevant", label: "Default order" },
                    { value: "popular", label: "Most Liked" },
                    { value: "exp", label: "Most Experienced" },
                    { value: "name", label: "Name (A–Z)" },
                  ]}
                  compact
                  className="w-full sm:w-auto"
                />
              </div>

              {/* View toggle */}
              <div className="col-start-2 row-start-1 flex shrink-0 items-center gap-1 border border-gray-200 rounded-xl p-1 bg-white">
                <button
                  onClick={() => setViewMode("list")}
                  aria-label="List view"
                  aria-pressed={viewMode === "list"}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
                    viewMode === "list" ? "bg-orange-50 text-orange-600" : "text-gray-400 hover:text-gray-600"
                  }`}
                >
                  <AiOutlineUnorderedList className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setViewMode("grid")}
                  aria-label="Grid view"
                  aria-pressed={viewMode === "grid"}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
                    viewMode === "grid" ? "bg-orange-50 text-orange-600" : "text-gray-400 hover:text-gray-600"
                  }`}
                >
                  <AiOutlineAppstore className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Body ── */}
      <div className="max-w-[1400px] mx-auto px-5 py-4 flex gap-6 items-start">

        {/* ── Filter sidebar (desktop) ── */}
        <aside className="hidden lg:flex lg:flex-col gap-4 w-60 shrink-0 sticky top-24 self-start">
          {profileBanner}
          <div className="bg-white border border-gray-100 rounded-2xl p-4 animate-fade-in-up hover:shadow-md transition-shadow duration-300">
            {filterPanel}
          </div>
        </aside>

        {/* ── Mobile filter drawer ── */}
        {mobileFiltersOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div
              className="absolute inset-0 bg-black/40 animate-fade-in"
              onClick={() => setMobileFiltersOpen(false)}
            />
            <div
              ref={mobileFiltersRef}
              id={mobileFiltersId}
              role="dialog"
              aria-modal="true"
              aria-label="Tutor filters"
              className="absolute right-0 top-0 bottom-0 w-72 bg-white overflow-y-auto p-5 shadow-xl animate-slide-in-right"
            >
              <div className="flex items-center justify-between mb-4">
                <span className="text-base font-semibold" style={{ color: NAVY }}>Filters</span>
                <button type="button" aria-label="Close filters" onClick={() => setMobileFiltersOpen(false)}>
                  <AiOutlineClose className="w-5 h-5 text-gray-500" />
                </button>
              </div>
              {filterPanel}
              <button
                onClick={() => setMobileFiltersOpen(false)}
                className="mt-4 w-full py-3 rounded-xl text-sm font-semibold text-white"
                style={{ background: ORANGE }}
              >
                {loading ? "Searching…" : "View results"}
              </button>
            </div>
          </div>
        )}

        {/* ── Teacher listing ── */}
        <div className="flex-1 min-w-0 flex flex-col gap-3" aria-busy={loading}>
          {likeError && (
            <div className="px-4 py-2.5 rounded-xl bg-red-50 border border-red-100 text-sm text-red-600">
              {likeError}
            </div>
          )}
          {loading ? (
            <div
              className={
                viewMode === "grid"
                  ? "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4"
                  : "flex flex-col gap-3"
              }
            >
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="bg-white border border-gray-100 rounded-xl p-4 animate-fade-in-up"
                  style={{ animationDelay: `${i * 60}ms` }}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-xl shrink-0 animate-shimmer" />
                    <div className="flex-1 min-w-0 flex flex-col gap-2">
                      <div className="h-3.5 w-2/3 rounded-full animate-shimmer" />
                      <div className="h-3 w-1/2 rounded-full animate-shimmer" />
                    </div>
                  </div>
                  <div className="h-3 w-1/3 rounded-full animate-shimmer mt-3" />
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div role="alert" className="bg-white border border-gray-100 rounded-2xl p-16 text-center text-sm text-red-500">
              <p>{loadError}</p>
              <button type="button" onClick={refresh} className="mt-3 font-semibold underline">Try again</button>
            </div>
          ) : results.length === 0 ? (
            <div className="bg-white border border-gray-100 rounded-2xl p-16 text-center">
              <div className="text-4xl mb-3">🔍</div>
              <div className="text-base font-semibold text-gray-700 mb-1">No tutors found</div>
              <div className="text-sm text-gray-400">
                Try adjusting your filters or search terms
              </div>
              <button
                onClick={clearSearchAndFilters}
                className="mt-4 px-5 py-2 rounded-xl text-sm font-semibold text-white"
                style={{ background: ORANGE }}
              >
                Clear search and filters
              </button>
            </div>
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {results.map((t, i) => (
                <TeacherCard
                  key={t.id}
                  t={t}
                  index={i}
                  liking={likingId === t.id}
                  onToggleLike={() => handleToggleLike(t.id, t.isLiked)}
                  onContact={() => { if (t.isAvailable) setContactTeacher(t); }}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {results.map((t, i) => (
                <TeacherListItem
                  key={t.id}
                  t={t}
                  index={i}
                  liking={likingId === t.id}
                  onToggleLike={() => handleToggleLike(t.id, t.isLiked)}
                  onContact={() => { if (t.isAvailable) setContactTeacher(t); }}
                />
              ))}
            </div>
          )}

          {/* The backend provides a next-page flag, not a total result count. */}
          {!loadError && (page > 1 || moreRecords || results.length > 0) && (
            <nav aria-label="Tutor pages" className="flex items-center justify-between gap-3 py-4 text-sm">
              <button
                type="button"
                onClick={() => setPage(page - 1)}
                disabled={loading || page <= 1}
                className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-gray-700 disabled:cursor-not-allowed disabled:opacity-40"
              >Previous</button>
              <span role="status" className="text-center text-gray-500">
                Page {page}{!loading && ` · ${results.length} tutors`}
              </span>
              <button
                type="button"
                onClick={() => setPage(page + 1)}
                disabled={loading || !moreRecords}
                className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-gray-700 disabled:cursor-not-allowed disabled:opacity-40"
              >Next</button>
            </nav>
          )}
        </div>
      </div>

      {ct?.isAvailable && (
        <ContactModal
          teacher={{
            id: ct.id,
            initials: ct.initials,
            name: ct.name,
            courses: ct.courses,
            verified: ct.verified,
            isAvailable: ct.isAvailable,
            bg: ct.bg,
            color: ct.color,
            tagline: [ct.expertise, ct.city].filter(Boolean).join(" · "),
          }}
          onClose={() => setContactTeacher(null)}
        />
      )}
    </div>
  );
}
