"use client";

import { notifySuccess } from "@/lib/notifications";

import Select from "@/components/ui/Select";
import DateOfBirthPicker from "@/components/ui/DateOfBirthPicker";
import useProfileImageCropper from "@/components/ui/useProfileImageCropper";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import BackLink from "@/components/common/BackLink";
import TeacherTestSeries from "./TeacherTestSeries";
import {
  AiOutlineUser,
  AiOutlineCamera,
  AiOutlineMail,
  AiOutlineEnvironment,
  AiOutlineCheckCircle,
  AiOutlineSave,
  AiOutlineCalendar,
} from "react-icons/ai";
import {
  BsStarFill,
  BsStar,
  BsShieldCheck,
  BsLightbulb,
} from "react-icons/bs";
import { FiBookOpen, FiZap } from "react-icons/fi";
import { MdOutlineSchool, MdOutlineWork } from "react-icons/md";
import AuthService from "@/services/auth.service";
import mentorService, {
  CourseOption,
  QualificationOption,
  DocumentNameOption,
  MentorProfileRecord,
  TeachingModeOption,
} from "@/services/mentor.service";

const NAVY = "#15213D";
const ORANGE = "#E8621A";
const ORANGE_BG = "#FFF3EC";
const ORANGE_BORDER = "#F8C9A8";
const NAVY_BG = "#EEF0F6";

const GENDERS = ["Male", "Female", "Other"];

/* ─── Section card wrapper ─────────────────────────── */
function SectionCard({
  icon,
  title,
  optional,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-100">
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: ORANGE_BG, color: ORANGE }}
        >
          {icon}
        </div>
        <h2 className="text-sm font-semibold" style={{ color: NAVY }}>
          {title}
        </h2>
        {optional && (
          <span
            className="ml-auto text-[10px] font-medium px-2 py-0.5 rounded-full"
            style={{ background: NAVY_BG, color: "#6B7280" }}
          >
            Optional
          </span>
        )}
      </div>
      <div className="px-6 py-5">{children}</div>
    </div>
  );
}

/* ─── Multi-select tags for id-based options ────────── */
function IdTagSelector({
  label,
  options,
  selected,
  onToggle,
  loading,
  emptyText,
  error,
}: {
  label?: string;
  options: { id: number; label: string }[];
  selected: number[];
  onToggle: (id: number) => void;
  loading?: boolean;
  emptyText?: string;
  error?: string;
}) {
  return (
    <div>
      {label && (
        <div className="text-xs font-medium text-gray-700 mb-2">{label}</div>
      )}
      {loading ? (
        <p className="text-xs text-gray-400">Loading options…</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {options.map((opt) => {
            const on = selected.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onToggle(opt.id)}
                aria-pressed={on}
                className="px-3 py-1.5 rounded-xl text-xs font-medium border transition-all duration-150"
                style={
                  on
                    ? { background: ORANGE_BG, color: ORANGE, borderColor: ORANGE_BORDER }
                    : { background: "#F9FAFB", color: "#6B7280", borderColor: "#E5E7EB" }
                }
              >
                {on ? "✓ " : ""}{opt.label}
              </button>
            );
          })}
          {options.length === 0 && (
            <span className="text-xs text-gray-300 italic">{emptyText ?? "No options available"}</span>
          )}
        </div>
      )}
      {error && (
        <p className="text-[11px] text-red-500 flex items-center gap-1 mt-2">
          <svg className="w-3 h-3 shrink-0" fill="currentColor" viewBox="0 0 20 20">
            <path
              fillRule="evenodd"
              d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
              clipRule="evenodd"
            />
          </svg>
          {error}
        </p>
      )}
    </div>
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
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-medium text-gray-700">
        {label}
        {required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      {children}
      {error ? (
        <p className="text-[11px] text-red-500 flex items-center gap-1">
          <svg className="w-3 h-3 shrink-0" fill="currentColor" viewBox="0 0 20 20">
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

const inputFocusStyle = { "--tw-ring-color": `${ORANGE}30` } as React.CSSProperties;

function fieldStyle(hasError?: boolean): React.CSSProperties {
  return hasError
    ? { ...inputFocusStyle, borderColor: "#F87171", backgroundColor: "#FEF2F2" }
    : inputFocusStyle;
}

/* ─── Completion helper ─────────────────────────────── */
function calcCompletion(f: {
  hasPhoto: boolean;
  gender: string;
  dob: string;
  totalExperience: string;
  expertise: string;
  about: string;
  tempAddress: string;
  permanentAddress: string;
  city: string;
  stateName: string;
  country: string;
  courseIds: number[];
  qualificationIds: number[];
}): { pct: number; items: { label: string; done: boolean }[] } {
  const items = [
    { label: "Profile photo", done: f.hasPhoto },
    { label: "Gender & date of birth", done: !!f.gender && !!f.dob },
    { label: "About / Bio (30+ chars)", done: f.about.trim().length > 30 },
    { label: "Expertise", done: !!f.expertise.trim() },
    { label: "Courses you teach", done: f.courseIds.length > 0 },
    { label: "Years of experience", done: !!f.totalExperience.trim() },
    { label: "Highest qualification", done: f.qualificationIds.length > 0 },
    { label: "Temporary & permanent address", done: !!f.tempAddress.trim() && !!f.permanentAddress.trim() },
    { label: "City, state & country", done: !!f.city.trim() && !!f.stateName.trim() && !!f.country.trim() },
  ];
  const done = items.filter((i) => i.done).length;
  return { pct: Math.round((done / items.length) * 100), items };
}

/* ─── Stars ─────────────────────────────────────────── */
function Stars({ n }: { n: number }) {
  return (
    <span className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((i) =>
        i <= n ? (
          <BsStarFill key={i} className="w-2.5 h-2.5 text-amber-400" />
        ) : (
          <BsStar key={i} className="w-2.5 h-2.5 text-gray-200" />
        ),
      )}
    </span>
  );
}

/* ─── Main component ────────────────────────────────── */
export default function TeacherProfile() {
  const router = useRouter();
  const photoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const idProofInputRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);

  /* Basic identity (display only — not part of the mentor profile payload) */
  const [photoUrl, setPhotoUrl] = useState<string>("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [bannerUrl, setBannerUrl] = useState<string>("");
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const { selectImage, readjustImage, editor: imageEditor, errors: imageErrors } = useProfileImageCropper((file, preview, target) => {
    if (target === "photo") { setPhotoFile(file); setPhotoUrl(preview); }
    else { setBannerFile(file); setBannerUrl(preview); }
  });
  const photoError = imageErrors.photo;
  const [firstName, setFirstName] = useState("Teacher");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("teacher@example.com");

  /* Existing profile fetched from the API, if the teacher already created one */
  const [existingProfile, setExistingProfile] = useState<MentorProfileRecord | null>(null);
  const [existingIdentityFileUrl, setExistingIdentityFileUrl] = useState<string | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);

  /* Mentor profile fields */
  const [gender, setGender] = useState("");
  const [dob, setDob] = useState("");
  const [totalExperience, setTotalExperience] = useState("");
  const [expertise, setExpertise] = useState("");
  const [about, setAbout] = useState("");
  const [isAvailable, setIsAvailable] = useState(true);
  const [tempAddress, setTempAddress] = useState("");
  const [permanentAddress, setPermanentAddress] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [country, setCountry] = useState("India");
  const [courseIds, setCourseIds] = useState<number[]>([]);
  const [qualificationIds, setQualificationIds] = useState<number[]>([]);
  const [teachingModeIds, setTeachingModeIds] = useState<number[]>([]);

  /* Optional identity verification */
  const [identityFile, setIdentityFile] = useState<File | null>(null);
  const [identityDocId, setIdentityDocId] = useState<number | undefined>(undefined);

  /* Dropdown option lists fetched from the API */
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [qualificationOptions, setQualificationOptions] = useState<QualificationOption[]>([]);
  const [documentNames, setDocumentNames] = useState<DocumentNameOption[]>([]);
  const [teachingModes, setTeachingModes] = useState<TeachingModeOption[]>([]);
  const [teachingModesError, setTeachingModesError] = useState("");
  const [teachingModesLoading, setTeachingModesLoading] = useState(true);
  const [teachingModesRevision, setTeachingModesRevision] = useState(0);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const [coursesRes, qualificationsRes, documentNamesRes, myProfileRes] = await Promise.all([
          mentorService.getCourses(),
          mentorService.getQualifications(),
          mentorService.getDocumentNames(),
          mentorService.getMyProfile(),
        ]);
        if (cancelled) return;
        setCourses(coursesRes);
        setQualificationOptions(qualificationsRes);
        setDocumentNames(documentNamesRes);

        const { profile: existing, basicUser } = myProfileRes;
        setExistingProfile(existing);
        if (existing) {
          if (existing.user?.email) setEmail(existing.user.email);
          if (existing.user?.first_name) setFirstName(existing.user.first_name);
          if (existing.user?.last_name) setLastName(existing.user.last_name);
          setGender(existing.gender || "");
          setDob(existing.date_of_birth || "");
          setTotalExperience(
            existing.total_expierence_in_years !== null ? String(existing.total_expierence_in_years) : "",
          );
          setExpertise(existing.expertise || "");
          setAbout(existing.about || "");
          setIsAvailable(existing.is_available !== false);
          setTempAddress(existing.temp_address || "");
          setPermanentAddress(existing.permanent_address || "");
          setCity(existing.city || "");
          setStateName(existing.state || "");
          setCountry(existing.country || "India");
          setCourseIds(existing.courses_can_teach.map((c) => c.id));
          setQualificationIds(existing.highest_qualification);
          setTeachingModeIds(existing.teaching_modes?.map((mode) => mode.id) ?? []);
          setIdentityDocId(existing.identity_verification_name?.id);
          if (existing.profile_pic) setPhotoUrl(existing.profile_pic);
          if (existing.banner) setBannerUrl(existing.banner);
          if (existing.identity_verification) setExistingIdentityFileUrl(existing.identity_verification);
        } else if (basicUser) {
          if (basicUser.first_name) setFirstName(basicUser.first_name);
          if (basicUser.last_name) setLastName(basicUser.last_name);
          if (basicUser.email) setEmail(basicUser.email);
        }
      } catch {
        if (!cancelled) setOptionsError("Couldn't load form options. Please refresh the page.");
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

  useEffect(() => {
    const controller = new AbortController();
    async function loadModes() {
      setTeachingModesLoading(true);
      setTeachingModesError("");
      try {
        const modes = await mentorService.getTeachingModes(controller.signal);
        if (!controller.signal.aborted) setTeachingModes(modes);
      } catch (error) {
        if (!controller.signal.aborted) setTeachingModesError(error instanceof Error ? error.message : "Unable to load teaching modes.");
      } finally {
        if (!controller.signal.aborted) setTeachingModesLoading(false);
      }
    }
    void loadModes();
    return () => controller.abort();
  }, [teachingModesRevision]);

  /* Computed */
  const hasExistingPhoto = !!existingProfile?.profile_pic;
  const { pct, items: completionItems } = calcCompletion({
    hasPhoto: !!photoFile || hasExistingPhoto,
    gender,
    dob,
    totalExperience,
    expertise,
    about,
    tempAddress,
    permanentAddress,
    city,
    stateName,
    country,
    courseIds,
    qualificationIds,
  });
  const initials = `${firstName[0] ?? "T"}${lastName[0] ?? ""}`.toUpperCase();
  const selectedCourseNames = courses.filter((c) => courseIds.includes(c.id)).map((c) => c.name);

  const genderError = showErrors && !gender ? "Please select your gender" : undefined;
  const dobError = showErrors && !dob ? "Date of birth is required" : undefined;
  const experienceError =
    showErrors && !totalExperience.trim() ? "Years of experience is required" : undefined;
  const expertiseError = showErrors && !expertise.trim() ? "Expertise is required" : undefined;
  const aboutError =
    showErrors && about.trim().length <= 30
      ? "Please write at least 30 characters"
      : undefined;
  const tempAddressError =
    showErrors && !tempAddress.trim() ? "Temporary address is required" : undefined;
  const permanentAddressError =
    showErrors && !permanentAddress.trim() ? "Permanent address is required" : undefined;
  const cityError = showErrors && !city.trim() ? "City is required" : undefined;
  const stateError = showErrors && !stateName.trim() ? "State is required" : undefined;
  const countryError = showErrors && !country.trim() ? "Country is required" : undefined;
  const coursesError =
    showErrors && courseIds.length === 0 ? "Select at least one course you can teach" : undefined;
  const qualificationsError =
    showErrors && qualificationIds.length === 0
      ? "Select at least one qualification"
      : undefined;

  function toggleId(list: number[], id: number, setter: (v: number[]) => void) {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    selectImage(file, "photo");
  }

  function handleBannerChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    selectImage(file, "banner");
  }

  function handleIdProofChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setIdentityFile(file);
  }

  async function handleSave() {
    setSaveError(null);

    if (
      !gender ||
      !dob ||
      !totalExperience.trim() ||
      !expertise.trim() ||
      about.trim().length <= 30 ||
      !tempAddress.trim() ||
      !permanentAddress.trim() ||
      !city.trim() ||
      !stateName.trim() ||
      !country.trim() ||
      courseIds.length === 0 ||
      qualificationIds.length === 0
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
        date_of_birth: dob,
        temp_address: tempAddress,
        permanent_address: permanentAddress,
        city,
        state: stateName,
        country,
        total_expierence_in_years: Number(totalExperience),
        expertise,
        about,
        is_available: isAvailable,
        // Preserve the saved list if the lookup could not be loaded.
        teaching_modes: teachingModesLoading || teachingModesError ? undefined : teachingModeIds,
        courses_can_teach: courseIds,
        highest_qualification: qualificationIds,
        identity_verification: identityFile ?? undefined,
        identity_verification_name: identityDocId,
      };

      if (existingProfile) {
        await mentorService.updateProfile(existingProfile.id, payload);
      } else {
        await mentorService.createProfile(payload);
      }
      notifySuccess("Profile saved successfully.", "profile-save");
      router.push("/dashboard");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Unable to save profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 font-sans">

      {/* ── Topbar ── */}
      <nav className="bg-white border-b border-gray-100 sticky top-0 z-50">
        <div className="max-w-[1400px] mx-auto px-5 h-16 flex items-center gap-4">
          <Link href="/dashboard" className="flex items-center gap-2.5 shrink-0">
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
          <div className="flex items-center gap-3">
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90 disabled:opacity-60"
              style={{ background: ORANGE }}
            >
              {saving ? (
                <>
                  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="white" strokeWidth="4" />
                    <path className="opacity-75" fill="white" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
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

            <button
              onClick={() => AuthService.logout()}
              className="hidden sm:flex px-3 py-2 rounded-xl text-xs font-medium text-gray-500 hover:bg-red-50 hover:text-red-600 border border-gray-200 transition-all"
            >
              Logout
            </button>
          </div>
        </div>
      </nav>

      <div className="mx-auto max-w-[1400px] px-5 pt-3">
        <BackLink href="/dashboard">Dashboard</BackLink>
      </div>

      {/* ── Body ── */}
      <div className="max-w-[1400px] mx-auto px-5 py-6">

        {/* Page heading */}
        <div className="mb-6">
          <h1 className="text-xl font-bold" style={{ color: NAVY }}>My Profile</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            This is how students and parents will find you on TutorNear
          </p>
        </div>

        <TeacherTestSeries className="mb-5" />

        {loadingProfile && (
          <div className="mb-5 px-4 py-3 rounded-xl bg-blue-50 border border-blue-100 text-sm text-blue-600">
            Loading your profile…
          </div>
        )}

        {(saveError || optionsError) && (
          <div className="mb-5 px-4 py-3 rounded-xl bg-red-50 border border-red-100 text-sm text-red-600">
            {saveError || optionsError}
          </div>
        )}

        <div className="flex gap-6 items-start">

          {/* ── Main form column ── */}
          <div className="flex-1 min-w-0 flex flex-col gap-5">

            {/* ── Cover Photo / Banner ── */}
            <div className="group relative aspect-[4/1] w-full rounded-2xl overflow-hidden bg-white border border-gray-100">
              {bannerUrl ? (
                <img src={bannerUrl} alt="Cover" className="w-full h-full object-cover" />
              ) : (
                <div
                  className="w-full h-full"
                  style={{ background: `linear-gradient(135deg, ${NAVY} 0%, #1A2F5E 55%, ${ORANGE} 160%)` }}
                />
              )}
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors" />
              <button
                type="button"
                onClick={() => bannerInputRef.current?.click()}
                disabled={saving || loadingProfile}
                className="absolute top-3 right-3 flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/90 backdrop-blur text-gray-700 shadow-sm hover:bg-white transition-all"
              >
                <AiOutlineCamera className="w-3.5 h-3.5" />
                {bannerUrl ? "Change cover" : "Add cover photo"}
              </button>
              {bannerFile && <button type="button" disabled={saving} onClick={() => readjustImage("banner")} className="absolute bottom-3 right-3 rounded-xl bg-white/90 px-3 py-1.5 text-xs font-semibold text-gray-700 shadow-sm hover:bg-white disabled:opacity-50">Adjust cover</button>}
              <input
                ref={bannerInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleBannerChange}
              />
            </div>
            {imageErrors.banner && <p role="alert" className="text-xs text-red-500">{imageErrors.banner}</p>}

            {/* ── Photo & Basic Info ── */}
            <SectionCard icon={<AiOutlineUser className="w-4 h-4" />} title="Photo & Basic Info" optional>
              {/* Photo upload */}
              <div className="flex items-center gap-5 mb-6 pb-5 border-b border-gray-100">
                <div className="relative shrink-0">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt="Profile"
                      className="w-20 h-20 rounded-2xl object-cover border-2 border-orange-200"
                    />
                  ) : (
                    <div
                      className="w-20 h-20 rounded-2xl flex items-center justify-center text-2xl font-bold text-white"
                      style={{ background: NAVY }}
                    >
                      {initials}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    disabled={saving || loadingProfile}
                    className="absolute -bottom-2 -right-2 w-7 h-7 rounded-full border-2 border-white flex items-center justify-center text-white transition-all hover:opacity-90"
                    style={{ background: ORANGE }}
                  >
                    <AiOutlineCamera className="w-3.5 h-3.5" />
                  </button>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handlePhotoChange}
                  />
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    disabled={saving || loadingProfile}
                    className="text-sm font-semibold px-4 py-2 rounded-xl border transition-all hover:bg-gray-50"
                    style={{ color: ORANGE, borderColor: ORANGE_BORDER, background: ORANGE_BG }}
                  >
                    {photoUrl ? "Change photo" : "Upload photo"}
                  </button>
                  {photoFile && <button type="button" disabled={saving} onClick={() => readjustImage("photo")} className="ml-3 text-xs font-semibold text-brand-orange hover:underline disabled:opacity-50">Adjust photo</button>}
                  <p className="text-xs text-gray-400 mt-1.5">
                    JPG, PNG or WebP · Crop and adjust before saving
                  </p>
                  {photoError && (
                    <p role="alert" className="mt-1.5 text-xs text-red-500">{photoError}</p>
                  )}
                  {hasExistingPhoto && !photoFile ? (
                    <p className="text-xs text-gray-400 mt-0.5">
                      Choose a new image to adjust your photo.
                    </p>
                  ) : (
                    <p className="text-xs text-gray-400 mt-0.5">
                      Optional — helps students recognize you
                    </p>
                  )}
                </div>
              </div>

              {/* Name row */}
              <div className="grid grid-cols-2 gap-4 mb-4">
                <Field label="First Name" required>
                  <input
                    className={inputCls}
                    style={inputFocusStyle}
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="e.g. Priya"
                  />
                </Field>
                <Field label="Last Name">
                  <input
                    className={inputCls}
                    style={inputFocusStyle}
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="e.g. Sharma"
                  />
                </Field>
              </div>

              <Field label="Email Address">
                <div className="flex items-center px-3.5 py-2.5 text-sm text-gray-500 border border-gray-100 rounded-xl bg-gray-50">
                  <AiOutlineMail className="w-4 h-4 mr-2 shrink-0 text-gray-400" />
                  {email}
                  <span className="ml-auto flex items-center gap-1 text-green-600 text-xs font-medium">
                    <AiOutlineCheckCircle className="w-3.5 h-3.5" /> Verified
                  </span>
                </div>
              </Field>
            </SectionCard>

            {/* ── Personal & Experience Details ── */}
            <SectionCard icon={<AiOutlineCalendar className="w-4 h-4" />} title="Personal & Experience Details">
              <div className="grid grid-cols-3 gap-4">
                <Field label="Gender" required error={genderError}>
                  <Select
                    aria-label="Gender"
                    value={gender}
                    onValueChange={setGender}
                    options={[{ value: "", label: "Select gender" }, ...GENDERS.map((gender) => ({ value: gender, label: gender }))]}
                    invalid={!!genderError}
                    required
                  />
                </Field>
                <Field label="Date of Birth" required error={dobError}>
                  <DateOfBirthPicker
                    value={dob}
                    onValueChange={setDob}
                    invalid={!!dobError}
                    required
                  />
                </Field>
                <Field label="Years of Experience" required error={experienceError}>
                  <input
                    type="number"
                    min="0"
                    className={inputCls}
                    style={fieldStyle(!!experienceError)}
                    value={totalExperience}
                    onChange={(e) => setTotalExperience(e.target.value)}
                    placeholder="e.g. 5"
                  />
                </Field>
              </div>
            </SectionCard>

            {/* ── About & Bio ── */}
            <SectionCard icon={<FiBookOpen className="w-4 h-4" />} title="About Me">
              <Field
                label="Bio / About"
                required
                hint="Write in first person. Describe your teaching approach, strengths, and what makes you unique."
                error={aboutError}
              >
                <textarea
                  className={`${inputCls} resize-none`}
                  style={fieldStyle(!!aboutError)}
                  rows={5}
                  value={about}
                  onChange={(e) => setAbout(e.target.value.slice(0, 600))}
                  placeholder="e.g. I'm a passionate mathematics teacher with 8+ years of experience helping students from Class 9 to JEE Advanced. My teaching focuses on concept clarity and problem-solving shortcuts..."
                />
                <div className="flex justify-between">
                  <span className="text-[11px] text-gray-400">Minimum 30 characters</span>
                  <span
                    className="text-[11px] font-medium"
                    style={{ color: about.length > 500 ? ORANGE : "#9FA9C4" }}
                  >
                    {about.length}/600
                  </span>
                </div>
              </Field>
            </SectionCard>

            {/* ── Teaching Details ── */}
            <SectionCard icon={<MdOutlineWork className="w-4 h-4" />} title="Teaching Details">
              <div className="mb-5 w-fit max-w-full">
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg py-1">
                  <input
                    type="checkbox"
                    name="is_available"
                    checked={isAvailable}
                    onChange={(event) => setIsAvailable(event.target.checked)}
                    disabled={loadingProfile || saving}
                    aria-describedby="teacher-availability-help"
                    className="h-4 w-4 shrink-0 rounded border-gray-300 accent-brand-orange focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange disabled:cursor-not-allowed"
                  />
                  <span>
                    <span className="block text-sm font-medium text-brand-navy">Currently available to teach</span>
                    <span id="teacher-availability-help" className="mt-0.5 block text-xs text-gray-500">
                      {isAvailable
                        ? "You’re available."
                        : "You’re unavailable."}
                    </span>
                  </span>
                </label>
              </div>
              <div className="mb-5">
                <Field
                  label="Expertise"
                  required
                  hint="A short label for what you're known for, e.g. Teaching, JEE Coaching"
                  error={expertiseError}
                >
                  <input
                    className={inputCls}
                    style={fieldStyle(!!expertiseError)}
                    value={expertise}
                    onChange={(e) => setExpertise(e.target.value)}
                    placeholder="e.g. Teaching"
                  />
                </Field>
              </div>

              <IdTagSelector
                label="Courses you can teach *"
                options={courses.map((c) => ({ id: c.id, label: c.name }))}
                selected={courseIds}
                onToggle={(id) => toggleId(courseIds, id, setCourseIds)}
                loading={loadingOptions}
                error={coursesError}
              />
              <fieldset disabled={saving || loadingProfile || teachingModesLoading || !!teachingModesError} className="mt-5 disabled:opacity-60">
                <legend className="mb-2 text-xs font-medium text-gray-700">Teaching modes (optional)</legend>
                <IdTagSelector
                  options={[
                    ...teachingModes.map((mode) => ({ id: mode.id, label: mode.name })),
                    ...(existingProfile?.teaching_modes ?? [])
                      .filter((mode) => !teachingModes.some((option) => option.id === mode.id))
                      .map((mode) => ({ id: mode.id, label: mode.name })),
                  ]}
                  selected={teachingModeIds}
                  onToggle={(id) => toggleId(teachingModeIds, id, setTeachingModeIds)}
                  loading={teachingModesLoading}
                  emptyText="No teaching modes available"
                />
                <p className="mt-2 text-[11px] text-gray-400">Select where you teach. You can choose more than one.</p>
              </fieldset>
              {teachingModesError && <p role="alert" className="mt-2 text-xs text-red-600">{teachingModesError} <button type="button" disabled={saving} onClick={() => setTeachingModesRevision((value) => value + 1)} className="font-medium underline">Try again</button></p>}
            </SectionCard>

            {/* ── Location ── */}
            <SectionCard icon={<AiOutlineEnvironment className="w-4 h-4" />} title="Location">
              <div className="grid grid-cols-2 gap-4 mb-4">
                <Field label="Temporary Address" required error={tempAddressError}>
                  <input
                    className={inputCls}
                    style={fieldStyle(!!tempAddressError)}
                    value={tempAddress}
                    onChange={(e) => setTempAddress(e.target.value)}
                    placeholder="e.g. Delhi 6"
                  />
                </Field>
                <Field label="Permanent Address" required error={permanentAddressError}>
                  <input
                    className={inputCls}
                    style={fieldStyle(!!permanentAddressError)}
                    value={permanentAddress}
                    onChange={(e) => setPermanentAddress(e.target.value)}
                    placeholder="e.g. Mumbai Bandra"
                  />
                </Field>
              </div>
              <div className="grid grid-cols-3 gap-4">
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

            {/* ── Qualifications ── */}
            <SectionCard icon={<MdOutlineSchool className="w-4 h-4" />} title="Qualifications & Education">
              <IdTagSelector
                label="Highest qualification *"
                options={qualificationOptions.map((q) => ({ id: q.id, label: q.degree_name }))}
                selected={qualificationIds}
                onToggle={(id) => toggleId(qualificationIds, id, setQualificationIds)}
                loading={loadingOptions}
                error={qualificationsError}
              />
            </SectionCard>

            {/* ── Identity Verification (optional) ── */}
            <SectionCard icon={<BsShieldCheck className="w-4 h-4" />} title="Identity Verification" optional>
              <div className="grid grid-cols-2 gap-4">
                <Field label="ID Document Type">
                  <Select
                    aria-label="ID Document Type"
                    value={identityDocId ?? ""}
                    onValueChange={(value) => setIdentityDocId(value ? Number(value) : undefined)}
                    options={[{ value: "", label: "Select document type" }, ...documentNames.map((document) => ({ value: document.id, label: document.name }))]}
                  />
                </Field>
                <Field label="Upload ID Proof" hint="JPG, PNG or PDF">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => idProofInputRef.current?.click()}
                      className="text-sm font-medium px-3.5 py-2.5 rounded-xl border transition-all hover:bg-gray-50 text-gray-600 border-gray-200"
                    >
                      {identityFile ? "Change file" : "Choose file"}
                    </button>
                    {identityFile ? (
                      <span className="text-xs text-gray-500 truncate">{identityFile.name}</span>
                    ) : existingIdentityFileUrl ? (
                      <a
                        href={existingIdentityFileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-blue-600 hover:underline truncate"
                      >
                        View current file
                      </a>
                    ) : null}
                    <input
                      ref={idProofInputRef}
                      type="file"
                      accept="image/*,.pdf"
                      className="hidden"
                      onChange={handleIdProofChange}
                    />
                  </div>
                </Field>
              </div>
            </SectionCard>

            {/* Bottom save */}
            <div className="flex justify-end gap-3 pb-8">
              <Link
                href="/dashboard"
                className="px-5 py-2.5 rounded-xl text-sm font-medium border border-gray-200 text-gray-600 hover:bg-gray-50 transition-all"
              >
                Cancel
              </Link>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90 disabled:opacity-60"
                style={{ background: ORANGE }}
              >
                {saving ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="white" strokeWidth="4" />
                      <path className="opacity-75" fill="white" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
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
          <aside className="hidden xl:flex flex-col w-72 shrink-0 sticky top-24 self-start gap-4">

            {/* Profile completion */}
            <div className="bg-white border border-gray-100 rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-4">
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center"
                  style={{ background: ORANGE_BG }}
                >
                  <FiZap className="w-3.5 h-3.5" style={{ color: ORANGE }} />
                </div>
                <h3 className="text-sm font-semibold" style={{ color: NAVY }}>
                  Profile Strength
                </h3>
              </div>

              {/* Progress ring */}
              <div className="flex flex-col items-center mb-4">
                <div className="relative">
                  <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="40" fill="none" stroke="#F3F4F6" strokeWidth="9" />
                    <circle
                      cx="50" cy="50" r="40" fill="none"
                      stroke={pct >= 80 ? "#16A34A" : pct >= 40 ? ORANGE : "#E5E7EB"}
                      strokeWidth="9" strokeLinecap="round"
                      strokeDasharray={`${(2 * Math.PI * 40 * pct) / 100} ${2 * Math.PI * 40}`}
                      style={{ transition: "stroke-dasharray 0.5s ease" }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span
                      className="text-xl font-bold"
                      style={{ color: pct >= 80 ? "#16A34A" : NAVY }}
                    >
                      {pct}%
                    </span>
                    <span className="text-[10px] text-gray-400">complete</span>
                  </div>
                </div>
                <div className="text-xs text-center text-gray-500 mt-1">
                  {pct < 100
                    ? `${completionItems.filter((i) => !i.done).length} sections remaining`
                    : "Profile complete! 🎉"}
                </div>
              </div>

              {/* Checklist */}
              <div className="flex flex-col gap-2">
                {completionItems.map((item) => (
                  <div key={item.label} className="flex items-center gap-2.5">
                    {item.done ? (
                      <AiOutlineCheckCircle className="w-4 h-4 text-green-500 shrink-0" />
                    ) : (
                      <div className="w-4 h-4 rounded-full border-2 border-gray-200 shrink-0" />
                    )}
                    <span
                      className={`text-xs flex-1 ${
                        item.done ? "text-green-700 line-through" : "text-gray-600"
                      }`}
                    >
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Live preview */}
            <div className="bg-white border border-gray-100 rounded-2xl p-5">
              <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
                Student Preview
              </div>
              <div className="border border-gray-100 rounded-xl p-3">
                <div className="flex items-start gap-3 mb-3">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt="preview"
                      className="w-10 h-10 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold text-white shrink-0"
                      style={{ background: NAVY }}
                    >
                      {initials}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="text-sm font-semibold text-gray-900 truncate">
                        {[firstName, lastName].filter(Boolean).join(" ") || "Your Name"}
                      </span>
                      <BsShieldCheck className="w-3.5 h-3.5 text-green-500 shrink-0" />
                    </div>
                    <div className="text-xs text-gray-500 truncate">
                      {expertise || (selectedCourseNames.length > 0 ? selectedCourseNames.slice(0, 2).join(", ") : "Your expertise")}
                      {totalExperience ? ` · ${totalExperience} yrs` : ""}
                    </div>
                    <div className="flex items-center gap-1 mt-0.5">
                      <Stars n={0} />
                      <span className="text-xs text-gray-400">No reviews yet</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1 mb-2.5">
                  {selectedCourseNames.slice(0, 3).map((s) => (
                    <span key={s} className="text-[10px] bg-gray-50 text-gray-500 px-2 py-0.5 rounded-full border border-gray-100">
                      {s}
                    </span>
                  ))}
                  {selectedCourseNames.length === 0 && (
                    <span className="text-[10px] text-gray-300 italic">No courses added</span>
                  )}
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-gray-400 flex items-center gap-0.5">
                      <AiOutlineEnvironment className="w-3 h-3" />
                      {city || "Location not set"}
                    </div>
                  </div>
                  <button
                    className="px-2.5 py-1 text-xs font-medium rounded-lg border border-gray-200 text-gray-400 cursor-default"
                    disabled
                  >
                    Contact
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-gray-400 mt-2 text-center">
                This is how students see your card
              </p>
            </div>

            {/* Tips */}
            <div
              className="rounded-2xl p-5 border"
              style={{ background: NAVY, borderColor: NAVY }}
            >
              <div className="flex items-center gap-2 mb-3">
                <BsLightbulb className="w-4 h-4 text-amber-400" />
                <span className="text-sm font-semibold text-white">Profile Tips</span>
              </div>
              <div className="flex flex-col gap-2.5">
                {[
                  "A clear bio with your teaching philosophy increases trust by 2×",
                  "Add your highest qualification for admin review",
                  "Upload an ID proof to help admins verify your profile",
                ].map((tip, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <span
                      className="w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0 mt-0.5"
                      style={{ background: ORANGE, color: "white" }}
                    >
                      {i + 1}
                    </span>
                    <span className="text-xs text-gray-300 leading-relaxed">{tip}</span>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>
      {imageEditor}
    </div>
  );
}
