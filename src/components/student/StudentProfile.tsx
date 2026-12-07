"use client";

import { notifySuccess } from "@/lib/notifications";

import Select from "@/components/ui/Select";
import DateOfBirthPicker from "@/components/ui/DateOfBirthPicker";
import useProfileImageCropper from "@/components/ui/useProfileImageCropper";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import BackLink from "@/components/common/BackLink";
import { StudentTestSeriesSection } from "@/components/test-series/StudentTests";
import {
  AiOutlineUser,
  AiOutlineCamera,
  AiOutlineMail,
  AiOutlineEnvironment,
  AiOutlineCheckCircle,
  AiOutlineSave,
  AiOutlineCalendar,
} from "react-icons/ai";
import { BsLightbulb } from "react-icons/bs";
import { FiBookOpen, FiZap } from "react-icons/fi";
import { MdOutlineSchool } from "react-icons/md";
import AuthService from "@/services/auth.service";
import studentService, { StudentProfileRecord } from "@/services/student.service";
import mentorService, { QualificationOption } from "@/services/mentor.service";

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
  about: string;
  tempAddress: string;
  permanentAddress: string;
  city: string;
  stateName: string;
  country: string;
  standardId: number | undefined;
}): { pct: number; items: { label: string; done: boolean }[] } {
  const items = [
    { label: "Profile photo", done: f.hasPhoto },
    { label: "Gender", done: !!f.gender },
    { label: "About you (30+ chars)", done: f.about.trim().length > 30 },
    { label: "Current class / qualification", done: f.standardId !== undefined },
    { label: "Temporary & permanent address", done: !!f.tempAddress.trim() && !!f.permanentAddress.trim() },
    { label: "City, state & country", done: !!f.city.trim() && !!f.stateName.trim() && !!f.country.trim() },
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
  const { selectImage, readjustImage, editor: imageEditor, errors: imageErrors } = useProfileImageCropper((file, preview, target) => {
    if (target === "photo") { setPhotoFile(file); setPhotoUrl(preview); }
    else { setBannerFile(file); setBannerUrl(preview); }
  });
  const photoError = imageErrors.photo;
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");

  /* Existing profile fetched from the API, if the student already created one */
  const [existingProfile, setExistingProfile] = useState<StudentProfileRecord | null>(null);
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
  const [standardOptions, setStandardOptions] = useState<QualificationOption[]>([]);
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

  const genderError = showErrors && !gender ? "Please select your gender" : undefined;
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
      router.push("/student");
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
        <BackLink href="/student">Find Tutors</BackLink>
      </div>

      {/* ── Body ── */}
      <div className="max-w-[1400px] mx-auto px-5 py-6">

        {/* Page heading */}
        <div className="mb-6">
          <h1 className="text-xl font-bold" style={{ color: NAVY }}>My Profile</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            This helps tutors understand what you&apos;re looking for
          </p>
        </div>

        <StudentTestSeriesSection />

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
            <div className="group relative aspect-[4/1] w-full overflow-hidden rounded-2xl border border-gray-100 bg-brand-navy">
              {bannerUrl ? <img src={bannerUrl} alt="Cover" className="h-full w-full object-cover" /> : <div className="h-full w-full bg-gradient-to-br from-brand-navy to-[#1A2F5E]" />}
              <button type="button" disabled={saving || loadingProfile} onClick={() => bannerInputRef.current?.click()} className="absolute right-3 top-3 flex items-center gap-1.5 rounded-xl bg-white/90 px-3 py-1.5 text-xs font-semibold text-gray-700 shadow-sm backdrop-blur hover:bg-white disabled:opacity-50">
                <AiOutlineCamera className="h-3.5 w-3.5" />{bannerUrl ? "Change cover" : "Add cover photo"}
              </button>
              {bannerFile && <button type="button" disabled={saving} onClick={() => readjustImage("banner")} className="absolute bottom-3 right-3 rounded-xl bg-white/90 px-3 py-1.5 text-xs font-semibold text-gray-700 shadow-sm hover:bg-white disabled:opacity-50">Adjust cover</button>}
              <input ref={bannerInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleBannerChange} />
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
                    placeholder="e.g. Aarav"
                  />
                </Field>
                <Field label="Last Name">
                  <input
                    className={inputCls}
                    style={inputFocusStyle}
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="e.g. Singh"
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

            {/* ── Personal Details ── */}
            <SectionCard icon={<AiOutlineCalendar className="w-4 h-4" />} title="Personal Details">
              <div className="grid grid-cols-2 gap-4">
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
                <Field label="Date of Birth">
                  <DateOfBirthPicker
                    value={dob}
                    onValueChange={setDob}
                  />
                </Field>
              </div>
            </SectionCard>

            {/* ── About ── */}
            <SectionCard icon={<FiBookOpen className="w-4 h-4" />} title="About Me">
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
                  <span className="text-[11px] text-gray-400">Minimum 30 characters</span>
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
                  <div className="text-sm font-medium text-gray-800">Currently looking for a mentor</div>
                  <div className="text-xs text-gray-400">Let tutors know you&apos;re actively searching</div>
                </div>
              </div>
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

            {/* ── Class / Qualification ── */}
            <SectionCard icon={<MdOutlineSchool className="w-4 h-4" />} title="Class / Qualification">
              <Field label="Current class or qualification" required error={standardError}>
                <Select
                  aria-label="Current class or qualification"
                  value={standardId ?? ""}
                  onValueChange={(value) => setStandardId(value ? Number(value) : undefined)}
                  options={[{ value: "", label: "Select your current class / qualification" }, ...standardOptions.map((standard) => ({ value: standard.id, label: standard.degree_name }))]}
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
                  "A clear bio about what you're studying helps tutors respond faster",
                  "Turn on \"Looking for a mentor\" so tutors know you're ready to start",
                  "Keep your address and city accurate to find nearby tutors",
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
