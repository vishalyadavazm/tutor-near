"use client";

import AccountActions from "@/components/common/AccountActions";
import NotesLink from "@/components/notes/NotesLink";

import { notifySuccess } from "@/lib/notifications";

import Select from "@/components/ui/Select";
import DateOfBirthPicker from "@/components/ui/DateOfBirthPicker";
import useProfileImageCropper from "@/components/ui/useProfileImageCropper";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import BackLink from "@/components/common/BackLink";
import { usePermissions } from "@/components/test-series/PermissionsProvider";
import {
  AiOutlineUser,
  AiOutlineCamera,
  AiOutlineEnvironment,
  AiOutlineSave,
  AiOutlineCalendar,
} from "react-icons/ai";
import { BsLightbulb } from "react-icons/bs";
import {
  FiArrowRight,
  FiBookOpen,
  FiCheck,
  FiChevronRight,
  FiZap,
} from "react-icons/fi";
import { MdOutlineSchool } from "react-icons/md";
import studentService, {
  StudentProfileRecord,
} from "@/services/student.service";
import mentorService, { QualificationOption } from "@/services/mentor.service";

const NAVY = "#15213D";
const ORANGE = "#E8621A";
const ORANGE_BG = "#FFF3EC";

const GENDERS = ["Male", "Female", "Other"];
const PROFILE_SECTIONS = [
  { id: "basic-info", label: "Basic info" },
  { id: "personal-details", label: "Personal details" },
  { id: "about-you", label: "About you" },
  { id: "location", label: "Location" },
  { id: "education", label: "Education" },
];

function ProfileTestLinks() {
  const access = usePermissions();
  if (access.error || !access.can("test_series", "read")) return null;
  return (
    <section
      aria-labelledby="profile-tests-title"
      className="rounded-2xl border border-gray-200 bg-white p-5"
    >
      <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-brand-orange">
        <FiBookOpen aria-hidden="true" className="h-4 w-4" />
      </span>
      <h2 id="profile-tests-title" className="font-semibold text-brand-navy">
        Keep learning
      </h2>
      <p className="mt-1 text-sm leading-6 text-gray-500">
        Practice with test series and review your progress.
      </p>
      <Link
        href="/student/test-series"
        className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-brand-orange px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
      >
        Explore test series <FiArrowRight aria-hidden="true" />
      </Link>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-gray-600">
        {access.can("test_attempt", "read") && (
          <Link
            href="/student/test-series/attempts"
            className="rounded hover:text-brand-orange focus-visible:outline-2 focus-visible:outline-brand-orange"
          >
            My attempts
          </Link>
        )}
        <Link
          href="/test-series/saved"
          className="rounded hover:text-brand-orange focus-visible:outline-2 focus-visible:outline-brand-orange"
        >
          Saved tests
        </Link>
      </div>
    </section>
  );
}

/* ─── Section card wrapper ─────────────────────────── */
function SectionCard({
  id,
  icon,
  title,
  children,
}: {
  id: string;
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-28 bg-white border border-gray-200 rounded-2xl overflow-hidden"
    >
      <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 sm:px-6">
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: ORANGE_BG, color: ORANGE }}
        >
          {icon}
        </div>
        <h2
          id={`${id}-title`}
          className="text-sm font-semibold"
          style={{ color: NAVY }}
        >
          {title}
        </h2>
      </div>
      <div className="px-5 py-5 sm:px-6">{children}</div>
    </section>
  );
}

/* ─── Input field helper ────────────────────────────── */
function Field({
  label,
  required,
  hint,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  const fieldId = React.useId();
  const fields = React.Children.map(children, (child) => {
    if (
      React.isValidElement<{ id?: string }>(child) &&
      (typeof child.type !== "string" ||
        ["input", "textarea", "select"].includes(child.type))
    )
      return React.cloneElement(child, { id: fieldId });
    return child;
  });
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={fieldId} className="text-xs font-medium text-gray-700">
        {label}
        {required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      {fields}
      {error ? (
        <p className="text-[11px] text-red-500 flex items-center gap-1">
          <svg
            className="w-3 h-3 shrink-0"
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path
              fillRule="evenodd"
              d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
              clipRule="evenodd"
            />
          </svg>
          {error}
        </p>
      ) : (
        hint && <p className="text-[11px] text-gray-400">{hint}</p>
      )}
    </div>
  );
}

const inputCls =
  "w-full px-3.5 py-2.5 text-sm text-gray-900 border border-gray-200 rounded-xl outline-none bg-white placeholder:text-gray-400 hover:border-gray-300 focus:border-orange-400 focus:ring-2 transition-all";

const inputFocusStyle = {
  "--tw-ring-color": `${ORANGE}30`,
} as React.CSSProperties;

function fieldStyle(hasError?: boolean): React.CSSProperties {
  return hasError
    ? { ...inputFocusStyle, borderColor: "#F87171", backgroundColor: "#FEF2F2" }
    : inputFocusStyle;
}

/* ─── Completion helper ─────────────────────────────── */
function calcCompletion(f: {
  hasPhoto: boolean;
  gender: string;
  about: string;
  tempAddress: string;
  permanentAddress: string;
  city: string;
  stateName: string;
  country: string;
  standardId: number | undefined;
}): { pct: number; items: { label: string; href: string; done: boolean }[] } {
  const items = [
    { label: "Profile photo", href: "#profile-overview", done: f.hasPhoto },
    { label: "Personal details", href: "#personal-details", done: !!f.gender },
    {
      label: "About you",
      href: "#about-you",
      done: f.about.trim().length > 30,
    },
    {
      label: "Class or qualification",
      href: "#education",
      done: f.standardId !== undefined,
    },
    {
      label: "Your addresses",
      href: "#location",
      done: !!f.tempAddress.trim() && !!f.permanentAddress.trim(),
    },
    {
      label: "City, state and country",
      href: "#location",
      done: !!f.city.trim() && !!f.stateName.trim() && !!f.country.trim(),
    },
  ];
  const done = items.filter((i) => i.done).length;
  return { pct: Math.round((done / items.length) * 100), items };
}

/* ─── Main component ────────────────────────────────── */
export default function StudentProfile() {
  const router = useRouter();
  const photoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);

  /* Basic identity (display only — not part of the student profile payload) */
  const [photoUrl, setPhotoUrl] = useState<string>("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [bannerUrl, setBannerUrl] = useState("");
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const {
    selectImage,
    readjustImage,
    editor: imageEditor,
    errors: imageErrors,
  } = useProfileImageCropper((file, preview, target) => {
    if (target === "photo") {
      setPhotoFile(file);
      setPhotoUrl(preview);
    } else {
      setBannerFile(file);
      setBannerUrl(preview);
    }
  });
  const photoError = imageErrors.photo;
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");

  /* Existing profile fetched from the API, if the student already created one */
  const [existingProfile, setExistingProfile] =
    useState<StudentProfileRecord | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);

  /* Student profile fields */
  const [gender, setGender] = useState("");
  const [dob, setDob] = useState("");
  const [about, setAbout] = useState("");
  const [lookingForMentor, setLookingForMentor] = useState(false);
  const [tempAddress, setTempAddress] = useState("");
  const [permanentAddress, setPermanentAddress] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [country, setCountry] = useState("India");
  const [standardId, setStandardId] = useState<number | undefined>(undefined);

  /* Dropdown option list fetched from the API */
  const [standardOptions, setStandardOptions] = useState<QualificationOption[]>(
    [],
  );
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const [standardsRes, myProfileRes] = await Promise.all([
          mentorService.getQualifications(),
          studentService.getMyProfile(),
        ]);
        if (cancelled) return;
        setStandardOptions(standardsRes);

        const { profile: existing, basicUser } = myProfileRes;
        setExistingProfile(existing);
        const user = existing?.user ?? basicUser;
        setFirstName(user?.first_name ?? "");
        setLastName(user?.last_name ?? "");
        setEmail(user?.email ?? "");
        if (existing) {
          setGender(existing.gender || "");
          setDob(existing.date_of_birth || "");
          setAbout(existing.about || "");
          setLookingForMentor(existing.looking_for_mentor);
          setTempAddress(existing.temp_address || "");
          setPermanentAddress(existing.permanent_address || "");
          setCity(existing.city || "");
          setStateName(existing.state || "");
          setCountry(existing.country || "India");
          setStandardId(existing.standard?.id);
          if (existing.profile_pic) setPhotoUrl(existing.profile_pic);
          if (existing.banner) setBannerUrl(existing.banner);
        }
      } catch {
        if (!cancelled)
          setOptionsError(
            "Couldn't load form options. Please refresh the page.",
          );
      } finally {
        if (!cancelled) {
          setLoadingOptions(false);
          setLoadingProfile(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  /* Computed */
  const hasExistingPhoto = !!existingProfile?.profile_pic;
  const { pct, items: completionItems } = calcCompletion({
    hasPhoto: !!photoFile || hasExistingPhoto,
    gender,
    about,
    tempAddress,
    permanentAddress,
    city,
    stateName,
    country,
    standardId,
  });
  const initials = `${firstName[0] ?? "S"}${lastName[0] ?? ""}`.toUpperCase();
  const fullName = [firstName.trim(), lastName.trim()]
    .filter(Boolean)
    .join(" ");
  const qualification =
    standardOptions.find((option) => option.id === standardId)?.degree_name ??
    (existingProfile?.standard?.id === standardId
      ? existingProfile?.standard?.name
      : undefined);
  const location = [city.trim(), stateName.trim()].filter(Boolean).join(", ");

  const genderError =
    showErrors && !gender ? "Please select your gender" : undefined;
  const aboutError =
    showErrors && about.trim().length <= 30
      ? "Please write at least 30 characters"
      : undefined;
  const tempAddressError =
    showErrors && !tempAddress.trim()
      ? "Temporary address is required"
      : undefined;
  const permanentAddressError =
    showErrors && !permanentAddress.trim()
      ? "Permanent address is required"
      : undefined;
  const cityError = showErrors && !city.trim() ? "City is required" : undefined;
  const stateError =
    showErrors && !stateName.trim() ? "State is required" : undefined;
  const countryError =
    showErrors && !country.trim() ? "Country is required" : undefined;
  const standardError =
    showErrors && standardId === undefined
      ? "Please select your current class or qualification"
      : undefined;

  function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    selectImage(file, "photo");
  }

  function handleBannerChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) selectImage(file, "banner");
  }

  async function handleSave() {
    if (saving || loadingProfile || loadingOptions) return;
    setSaveError(null);

    if (
      !gender ||
      about.trim().length <= 30 ||
      !tempAddress.trim() ||
      !permanentAddress.trim() ||
      !city.trim() ||
      !stateName.trim() ||
      !country.trim() ||
      standardId === undefined
    ) {
      setShowErrors(true);
      setSaveError("Please fill in all required fields before saving.");
      return;
    }

    setShowErrors(false);
    setSaving(true);
    try {
      const payload = {
        profile_pic: photoFile ?? undefined,
        banner: bannerFile ?? undefined,
        gender,
        date_of_birth: dob || undefined,
        about,
        looking_for_mentor: lookingForMentor,
        temp_address: tempAddress,
        permanent_address: permanentAddress,
        city,
        state: stateName,
        country,
        standard: standardId,
      };

      if (existingProfile) {
        await studentService.updateProfile(existingProfile.id, payload);
      } else {
        await studentService.createProfile(payload);
      }
      notifySuccess("Profile saved successfully.", "profile-save");
      window.dispatchEvent(new Event("account-profile-updated"));
      router.push("/student");
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Unable to save profile.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 font-sans">
      {/* ── Topbar ── */}
      <nav className="bg-white border-b border-gray-100 sticky top-0 z-50">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 min-h-16 py-3 flex flex-wrap items-center gap-3">
          <Link href="/student" className="flex items-center gap-2.5 shrink-0">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: NAVY }}
            >
              <svg className="w-4 h-4" fill="white" viewBox="0 0 24 24">
                <path d="M12 3L1 9l11 6 9-4.91V17h2V9L12 3zM5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82z" />
              </svg>
            </div>
            <span className="text-base font-semibold">
              <span style={{ color: NAVY }}>Tutor</span>
              <span style={{ color: ORANGE }}>Near</span>
            </span>
          </Link>

          <div className="flex-1" />

          {/* Right */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleSave}
              disabled={saving || loadingProfile || loadingOptions}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90 disabled:opacity-60"
              style={{ background: ORANGE }}
            >
              {saving ? (
                <>
                  <svg
                    className="w-4 h-4 animate-spin"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="white"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="white"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                    />
                  </svg>
                  Saving…
                </>
              ) : (
                <>
                  <AiOutlineSave className="w-4 h-4" />
                  Save Profile
                </>
              )}
            </button>

            <NotesLink />
            <AccountActions disabled={saving} />
          </div>
        </div>
      </nav>

      <div className="mx-auto max-w-[1240px] px-4 sm:px-6 pt-5">
        <BackLink href="/student">Find Tutors</BackLink>
      </div>

      {/* ── Body ── */}
      <main className="max-w-[1240px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Page heading */}
        <div className="mb-6">
          <h1
            className="text-2xl font-bold tracking-tight"
            style={{ color: NAVY }}
          >
            My profile
          </h1>
          <p className="text-sm leading-6 text-gray-500 mt-1">
            Manage your details and tell tutors what you want to learn.
          </p>
        </div>

        {loadingProfile && (
          <div
            role="status"
            className="mb-5 px-4 py-3 rounded-xl bg-blue-50 border border-blue-100 text-sm text-blue-600"
          >
            Loading your profile…
          </div>
        )}

        {(saveError || optionsError) && (
          <div
            role="alert"
            className="mb-5 px-4 py-3 rounded-xl bg-red-50 border border-red-100 text-sm text-red-600"
          >
            {saveError || optionsError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 items-start lg:grid-cols-[minmax(0,1fr)_288px]">
          {/* ── Main form column ── */}
          <div className="min-w-0 flex flex-col gap-5">
            <section
              id="profile-overview"
              aria-label="Profile overview"
              className="scroll-mt-28 overflow-hidden rounded-2xl border border-gray-200 bg-white"
            >
              <div
                className={`group relative w-full overflow-hidden bg-brand-navy ${bannerUrl ? "aspect-[4/1]" : "h-24 sm:h-28"}`}
              >
                {bannerUrl ? (
                  <img
                    src={bannerUrl}
                    alt="Your profile cover"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.12)_1px,transparent_0)] bg-size-[20px_20px]"
                  />
                )}
                <button
                  type="button"
                  disabled={saving || loadingProfile}
                  onClick={() => bannerInputRef.current?.click()}
                  className="absolute right-3 top-3 flex items-center gap-1.5 rounded-xl bg-white/90 px-3 py-1.5 text-xs font-semibold text-gray-700 shadow-sm backdrop-blur hover:bg-white disabled:opacity-50"
                >
                  <AiOutlineCamera className="h-3.5 w-3.5" />
                  {bannerUrl ? "Change cover" : "Add cover photo"}
                </button>
                {bannerFile && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => readjustImage("banner")}
                    className="absolute bottom-3 right-3 rounded-xl bg-white/90 px-3 py-1.5 text-xs font-semibold text-gray-700 shadow-sm hover:bg-white disabled:opacity-50"
                  >
                    Adjust cover
                  </button>
                )}
                <input
                  ref={bannerInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleBannerChange}
                />
              </div>
              <div className="px-5 pb-5 sm:px-6 sm:pb-6">
                <div className="relative -mt-9 mb-3 flex flex-wrap items-end justify-between gap-3">
                  <div className="relative shrink-0 rounded-2xl border-4 border-white bg-white shadow-sm">
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt="Your profile photo"
                        className="h-20 w-20 rounded-xl object-cover sm:h-24 sm:w-24"
                      />
                    ) : (
                      <div className="flex h-20 w-20 items-center justify-center rounded-xl bg-slate-100 text-2xl font-bold text-brand-navy sm:h-24 sm:w-24">
                        {loadingProfile ? (
                          <AiOutlineUser aria-hidden="true" />
                        ) : (
                          initials
                        )}
                      </div>
                    )}
                    <button
                      type="button"
                      aria-label="Change profile photo"
                      onClick={() => photoInputRef.current?.click()}
                      disabled={saving || loadingProfile}
                      className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-brand-orange text-white hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange disabled:opacity-50"
                    >
                      <AiOutlineCamera
                        aria-hidden="true"
                        className="h-3.5 w-3.5"
                      />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pb-1">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      disabled={saving || loadingProfile}
                      className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-600 transition hover:border-orange-200 hover:text-brand-orange disabled:opacity-50"
                    >
                      {photoUrl ? "Change photo" : "Upload photo"}
                    </button>
                    {photoFile && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => readjustImage("photo")}
                        className="text-xs font-semibold text-brand-orange hover:underline disabled:opacity-50"
                      >
                        Adjust photo
                      </button>
                    )}
                  </div>
                </div>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handlePhotoChange}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="break-words text-xl font-semibold text-brand-navy">
                    {loadingProfile
                      ? "Loading your details…"
                      : fullName || "Your student profile"}
                  </h2>
                  <span className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-500">
                    Student
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs text-gray-500">
                  {qualification && (
                    <span className="inline-flex items-center gap-1.5">
                      <MdOutlineSchool
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0"
                      />
                      {qualification}
                    </span>
                  )}
                  {location && (
                    <span className="inline-flex items-center gap-1.5">
                      <AiOutlineEnvironment
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0"
                      />
                      {location}
                    </span>
                  )}
                  {!loadingProfile && (
                    <span
                      className={`inline-flex items-center gap-1.5 ${lookingForMentor ? "text-emerald-700" : "text-gray-500"}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${lookingForMentor ? "bg-emerald-500" : "bg-gray-300"}`}
                      />
                      {lookingForMentor
                        ? "Looking for a mentor"
                        : "Not currently looking for a mentor"}
                    </span>
                  )}
                </div>
                <p className="mt-3 text-[11px] leading-5 text-gray-400">
                  Photo and cover are optional. JPG, PNG or WebP. Crop and
                  adjust before saving.
                </p>
                {photoError && (
                  <p role="alert" className="mt-2 text-xs text-red-500">
                    {photoError}
                  </p>
                )}
                {imageErrors.banner && (
                  <p role="alert" className="mt-2 text-xs text-red-500">
                    {imageErrors.banner}
                  </p>
                )}
              </div>
              <nav
                aria-label="Profile sections"
                className="flex flex-wrap gap-x-1 gap-y-1 border-t border-gray-100 bg-gray-50/70 px-3 py-2 sm:px-4"
              >
                {PROFILE_SECTIONS.map((section) => (
                  <a
                    key={section.id}
                    href={`#${section.id}`}
                    className="rounded-lg px-2.5 py-2 text-xs font-medium text-gray-600 transition hover:bg-white hover:text-brand-orange focus-visible:outline-2 focus-visible:outline-brand-orange"
                  >
                    {section.label}
                  </a>
                ))}
              </nav>
            </section>

            {/* Basic account information */}
            <SectionCard
              id="basic-info"
              icon={<AiOutlineUser className="w-4 h-4" />}
              title="Basic information"
            >
              {/* Name row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                <Field label="First name">
                  <input
                    aria-label="First name"
                    className={`${inputCls} !bg-gray-50 !text-gray-500`}
                    style={inputFocusStyle}
                    value={firstName}
                    readOnly
                  />
                </Field>
                <Field label="Last name">
                  <input
                    aria-label="Last name"
                    className={`${inputCls} !bg-gray-50 !text-gray-500`}
                    style={inputFocusStyle}
                    value={lastName}
                    readOnly
                  />
                </Field>
              </div>

              <Field label="Email address">
                <input
                  aria-label="Email address"
                  readOnly
                  value={email}
                  className={`${inputCls} !bg-gray-50 !text-gray-500`}
                />
              </Field>
              <p className="mt-3 text-xs leading-5 text-gray-400">
                Your name and email are linked to your sign-in account.
              </p>
            </SectionCard>

            {/* ── Personal Details ── */}
            <SectionCard
              id="personal-details"
              icon={<AiOutlineCalendar className="w-4 h-4" />}
              title="Personal details"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Gender" required error={genderError}>
                  <Select
                    aria-label="Gender"
                    value={gender}
                    onValueChange={setGender}
                    options={[
                      { value: "", label: "Select gender" },
                      ...GENDERS.map((gender) => ({
                        value: gender,
                        label: gender,
                      })),
                    ]}
                    invalid={!!genderError}
                    required
                  />
                </Field>
                <Field label="Date of Birth">
                  <DateOfBirthPicker value={dob} onValueChange={setDob} />
                </Field>
              </div>
            </SectionCard>

            {/* ── About ── */}
            <SectionCard
              id="about-you"
              icon={<FiBookOpen className="w-4 h-4" />}
              title="About you"
            >
              <Field
                label="Bio / About"
                required
                hint="Describe what you're studying and what kind of help you're looking for."
                error={aboutError}
              >
                <textarea
                  className={`${inputCls} resize-none`}
                  style={fieldStyle(!!aboutError)}
                  rows={5}
                  value={about}
                  onChange={(e) => setAbout(e.target.value.slice(0, 600))}
                  placeholder="e.g. I'm in Class 11 preparing for JEE and looking for help with Physics and Mathematics..."
                />
                <div className="flex justify-between">
                  <span className="text-[11px] text-gray-400">
                    Minimum 30 characters
                  </span>
                  <span
                    className="text-[11px] font-medium"
                    style={{ color: about.length > 500 ? ORANGE : "#9FA9C4" }}
                  >
                    {about.length}/600
                  </span>
                </div>
              </Field>

              <div className="mt-5 flex items-center gap-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={lookingForMentor}
                  aria-labelledby="mentor-search-label"
                  onClick={() => setLookingForMentor((v) => !v)}
                  className="relative w-10 h-6 rounded-full transition-all shrink-0"
                  style={{ background: lookingForMentor ? ORANGE : "#E5E7EB" }}
                >
                  <span
                    className="absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all"
                    style={{ left: lookingForMentor ? "18px" : "2px" }}
                  />
                </button>
                <div>
                  <div
                    id="mentor-search-label"
                    className="text-sm font-medium text-gray-800"
                  >
                    Currently looking for a mentor
                  </div>
                  <div className="text-xs text-gray-400">
                    Let tutors know you&apos;re actively searching
                  </div>
                </div>
              </div>
            </SectionCard>

            {/* ── Location ── */}
            <SectionCard
              id="location"
              icon={<AiOutlineEnvironment className="w-4 h-4" />}
              title="Location"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                <Field
                  label="Temporary Address"
                  required
                  error={tempAddressError}
                >
                  <input
                    className={inputCls}
                    style={fieldStyle(!!tempAddressError)}
                    value={tempAddress}
                    onChange={(e) => setTempAddress(e.target.value)}
                    placeholder="e.g. Delhi 6"
                  />
                </Field>
                <Field
                  label="Permanent Address"
                  required
                  error={permanentAddressError}
                >
                  <input
                    className={inputCls}
                    style={fieldStyle(!!permanentAddressError)}
                    value={permanentAddress}
                    onChange={(e) => setPermanentAddress(e.target.value)}
                    placeholder="e.g. Mumbai Bandra"
                  />
                </Field>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Field label="City" required error={cityError}>
                  <input
                    className={inputCls}
                    style={fieldStyle(!!cityError)}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Delhi"
                  />
                </Field>
                <Field label="State" required error={stateError}>
                  <input
                    className={inputCls}
                    style={fieldStyle(!!stateError)}
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="e.g. Delhi"
                  />
                </Field>
                <Field label="Country" required error={countryError}>
                  <input
                    className={inputCls}
                    style={fieldStyle(!!countryError)}
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="e.g. India"
                  />
                </Field>
              </div>
            </SectionCard>

            {/* ── Class / Qualification ── */}
            <SectionCard
              id="education"
              icon={<MdOutlineSchool className="w-4 h-4" />}
              title="Class or qualification"
            >
              <Field
                label="Current class or qualification"
                required
                error={standardError}
              >
                <Select
                  aria-label="Current class or qualification"
                  value={standardId ?? ""}
                  onValueChange={(value) =>
                    setStandardId(value ? Number(value) : undefined)
                  }
                  options={[
                    {
                      value: "",
                      label: "Select your current class / qualification",
                    },
                    ...standardOptions.map((standard) => ({
                      value: standard.id,
                      label: standard.degree_name,
                    })),
                  ]}
                  disabled={loadingOptions}
                  invalid={!!standardError}
                  required
                />
              </Field>
            </SectionCard>

            {/* Bottom save */}
            <div className="flex justify-end gap-3 pb-8">
              <Link
                href="/student"
                className="px-5 py-2.5 rounded-xl text-sm font-medium border border-gray-200 text-gray-600 hover:bg-gray-50 transition-all"
              >
                Cancel
              </Link>
              <button
                onClick={handleSave}
                disabled={saving || loadingProfile || loadingOptions}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90 disabled:opacity-60"
                style={{ background: ORANGE }}
              >
                {saving ? (
                  <>
                    <svg
                      className="w-4 h-4 animate-spin"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="white"
                        strokeWidth="4"
                      />
                      <path
                        className="opacity-75"
                        fill="white"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                      />
                    </svg>
                    Saving…
                  </>
                ) : (
                  <>
                    <AiOutlineSave className="w-4 h-4" />
                    Save Profile
                  </>
                )}
              </button>
            </div>
          </div>

          {/* ── Right sidebar ── */}
          <aside
            aria-label="Profile guidance and learning"
            className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-1 lg:self-start"
          >
            <section
              aria-labelledby="completion-title"
              className="rounded-2xl border border-gray-200 bg-white p-5"
            >
              <div className="mb-4 flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-50 text-brand-orange">
                  <FiZap aria-hidden="true" className="h-4 w-4" />
                </span>
                <h2
                  id="completion-title"
                  className="text-sm font-semibold text-brand-navy"
                >
                  Profile completion
                </h2>
              </div>
              {loadingProfile ? (
                <p role="status" className="py-3 text-sm text-gray-400">
                  Loading progress...
                </p>
              ) : (
                <>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-3xl font-bold tracking-tight text-brand-navy">
                      {pct}
                      <span className="ml-0.5 text-lg text-gray-400">%</span>
                    </span>
                    <span className="text-xs text-gray-500">
                      {completionItems.filter((item) => item.done).length} of{" "}
                      {completionItems.length} complete
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Profile completion"
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-100"
                  >
                    <div
                      className="h-full rounded-full bg-brand-orange transition-[width] motion-reduce:transition-none"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="mt-3 text-xs leading-5 text-gray-500">
                    {pct === 100
                      ? "Your profile is complete. Keep your details up to date."
                      : "Add your details so tutors can understand your learning needs."}
                  </p>
                  <ul className="mt-4 space-y-1">
                    {completionItems.map((item) => (
                      <li key={item.label}>
                        <a
                          href={item.href}
                          className="group flex items-center gap-2 rounded-lg px-1 py-2 text-xs text-gray-600 transition hover:bg-gray-50 hover:text-brand-orange focus-visible:outline-2 focus-visible:outline-brand-orange"
                        >
                          {item.done ? (
                            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                              <FiCheck aria-hidden="true" className="h-3 w-3" />
                            </span>
                          ) : (
                            <span
                              aria-hidden="true"
                              className="h-4 w-4 shrink-0 rounded-full border border-gray-200"
                            />
                          )}
                          <span className="sr-only">
                            {item.done ? "Complete: " : "Incomplete: "}
                          </span>
                          <span className="flex-1">{item.label}</span>
                          <FiChevronRight
                            aria-hidden="true"
                            className="h-3.5 w-3.5 text-gray-300 group-hover:text-brand-orange"
                          />
                        </a>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
            <ProfileTestLinks />
            <section
              aria-labelledby="profile-tips-title"
              className="rounded-2xl border border-orange-100 bg-[#FFF9F5] p-5"
            >
              <div className="mb-3 flex items-center gap-2">
                <BsLightbulb
                  aria-hidden="true"
                  className="h-4 w-4 text-brand-orange"
                />
                <h2
                  id="profile-tips-title"
                  className="text-sm font-semibold text-brand-navy"
                >
                  A useful profile starts here
                </h2>
              </div>
              <p className="text-xs leading-6 text-gray-600">
                Share your current class, subjects and learning goals. Keep your
                location up to date, and let tutors know when you need a mentor.
              </p>
            </section>
          </aside>
        </div>
      </main>
      {imageEditor}
    </div>
  );
}
