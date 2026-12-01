"use client";

import { notifySuccess } from "@/lib/notifications";

import Select from "@/components/ui/Select";
import TeacherEnquiryButton from "@/components/shared/TeacherEnquiryButton";
import MentorEnquiryStatus from "@/components/shared/MentorEnquiryStatus";

import { useState, useEffect, useRef } from "react";
import { AiOutlineClose, AiOutlinePhone, AiOutlineUser, AiOutlineMail } from "react-icons/ai";
import { BsShieldCheck, BsCheckCircleFill } from "react-icons/bs";
import enquiryService from "@/services/enquiry.service";
import mentorService from "@/services/mentor.service";
import studentService from "@/services/student.service";
import { getRole } from "@/utils/auth";

const NAVY = "#15213D";
const ORANGE = "#E8621A";

const SUBJECTS = [
  "Mathematics", "Physics", "Chemistry", "Biology",
  "English", "Hindi", "History", "Geography",
  "Computer Science", "Economics", "Accountancy", "Music",
];

const GRADES = [
  "Class 1 – 5 (Primary)",
  "Class 6 – 8 (Middle)",
  "Class 9 – 10 (Secondary)",
  "Class 11 – 12 (Sr. Secondary)",
  "JEE / NEET Aspirant",
  "IELTS / TOEFL",
  "Graduation Level",
  "Other",
];

interface Teacher {
  id: number;
  initials: string;
  name: string;
  tagline?: string;
  courses: string[];
  verified: boolean;
  isAvailable: boolean;
  bg: string;
  color: string;
}

interface Props {
  teacher: Teacher;
  onClose: () => void;
  onContacted?: (status: string | null) => void;
}

export default function ContactModal({ teacher, onClose, onContacted }: Props) {
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [availabilityChanged, setAvailabilityChanged] = useState(false);
  const [existingEnquiry, setExistingEnquiry] = useState<{ status: string | null } | null>(null);
  const isAvailable = teacher.isAvailable && !availabilityChanged;

  const [name, setName]           = useState("");
  const [phone, setPhone]         = useState("");
  const [email, setEmail]         = useState("");
  const [subject, setSubject]     = useState(teacher.courses[0] ?? "");
  const [grade, setGrade]         = useState("");
  const [message, setMessage]     = useState("");
  const [enquirerType, setEnquirerType] = useState<"student" | "parent">(() => getRole() === "parent" ? "parent" : "student");
  const [errors, setErrors]       = useState<Record<string, string>>({});

  const overlayRef = useRef<HTMLDivElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const submissionLock = useRef(false);

  /* close on Escape */
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  /* lock body scroll */
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const role = getRole();
    if (!role) return;

    async function loadContactDetails() {
      try {
        const details = role === "teacher"
          ? await mentorService.getMyProfile().then(({ profile, basicUser }) => {
              const user = profile?.user ?? basicUser;
              return user ? {
                name: [user.first_name, user.last_name].filter(Boolean).join(" "),
                phone: user.phone,
                email: user.email,
              } : null;
            })
          : await studentService.getMyProfile().then(({ profile, basicUser }) => {
              const user = profile?.user ?? basicUser;
              return user ? {
                name: [user.first_name, user.last_name].filter(Boolean).join(" ") || ("name" in user ? user.name : ""),
                phone: user.phone,
                email: user.email,
              } : null;
            });

        if (cancelled || !details) return;
        setName((current) => current || details.name);
        setPhone((current) => current || details.phone || "");
        setEmail((current) => current || details.email || "");
      } catch {
        if (!cancelled) {
          setErrors((current) => ({
            ...current,
            profile: "Could not load your saved contact details. Please enter them manually.",
          }));
        }
      }
    }

    void loadContactDetails();
    return () => {
      cancelled = true;
    };
  }, []);

  function validate() {
    const errs: Record<string, string> = {};
    if (!name.trim())  errs.name  = "Name is required";
    if (!phone.trim()) errs.phone = "Phone is required";
    else if (!/^\d{10}$/.test(phone.replace(/\s/g, ""))) errs.phone = "Enter a valid 10-digit number";
    if (!grade) errs.grade = "Please select a grade";
    if (!message.trim()) errs.message = "Message is required";
    return errs;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submissionLock.current || submitted || existingEnquiry) return;
    if (!isAvailable) {
      setErrors({ submit: "This teacher is currently unavailable for new enquiries." });
      return;
    }
    const errs = validate();
    if (Object.keys(errs).length) {
      setErrors(errs);
      if (errs.message) {
        messageRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        messageRef.current?.focus({ preventScroll: true });
      }
      return;
    }
    setErrors({});
    submissionLock.current = true;
    setLoading(true);
    const enquiryMessage = [
      `Teacher: ${teacher.name}`,
      "Request type: inquiry",
      "",
      message.trim(),
    ].filter((line): line is string => line !== null).join("\n");

    try {
      // Contact and availability can change while the enquiry form is open.
      const latest = await mentorService.getProfileById(teacher.id);
      if (latest?.is_mentor_contacted === true) {
        const status = latest.enquiry_status ?? null;
        setExistingEnquiry({ status });
        onContacted?.(status);
        return;
      }
      if (!latest?.profile || latest.profile.is_available === false) {
        setAvailabilityChanged(true);
        setErrors({ submit: "This teacher is currently unavailable for new enquiries." });
        return;
      }
      await enquiryService.create({
        name: name.trim(),
        phone: phone.replace(/\s/g, ""),
        email: email.trim(),
        subject_of_interest: subject,
        class_of_interest: grade,
        enquirer_type: enquirerType,
        message: enquiryMessage,
        mentor: teacher.id,
      });
      setSubmitted(true);
      onContacted?.(null);
    } catch (error) {
      setErrors({
        submit: error instanceof Error ? error.message : "Unable to send your enquiry.",
      });
    } finally {
      submissionLock.current = false;
      setLoading(false);
    }
  }

  return (
    /* Overlay */
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 animate-fade-in"
      style={{ background: "rgba(10,22,40,0.65)", backdropFilter: "blur(4px)" }}
      onClick={(e) => { if (e.target === overlayRef.current) onClose(); }}
    >
      {/* Panel */}
      <div
        className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden animate-pop-in"
        style={{ maxHeight: "90vh" }}
      >
        {/* Colored header strip */}
        <div
          className="px-6 pt-5 pb-4"
          style={{ background: `linear-gradient(135deg, ${NAVY} 0%, #1A2F5E 100%)` }}
        >
          {/* Close */}
          <button
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white hover:bg-white/20 transition-all"
          >
            <AiOutlineClose className="w-4 h-4" />
          </button>

          {/* Teacher mini-card */}
          <div className="flex items-center gap-3">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center text-base font-black shrink-0 shadow-lg"
              style={{ background: teacher.bg, color: teacher.color }}
            >
              {teacher.initials}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-white font-bold text-sm">{teacher.name}</span>
                {teacher.verified && <BsShieldCheck className="w-4 h-4 text-blue-300 shrink-0" />}
              </div>
              <p className="text-blue-200 text-xs truncate mt-0.5">
                {teacher.tagline ?? teacher.courses.join(", ")}
              </p>
            </div>
          </div>

        </div>

        {/* Success state */}
        {submitted ? (
          <div className="flex flex-col items-center justify-center py-14 px-6 text-center">
            <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mb-4 animate-pop-in">
              <BsCheckCircleFill className="w-8 h-8 text-green-500" />
            </div>
            <h3 className="text-lg font-bold text-gray-900 mb-2 animate-fade-in-up">
              Inquiry Sent!
            </h3>
            <p className="text-sm text-gray-500 leading-relaxed max-w-xs">
              {teacher.name} will get back to you when available.
            </p>
            <button
              onClick={() => { notifySuccess("Enquiry sent successfully.", "enquiry-send"); onClose(); }}
              className="mt-6 px-8 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90"
              style={{ background: ORANGE }}
            >
              Done
            </button>
          </div>
        ) : existingEnquiry ? (
          <div className="space-y-4 p-6"><p className="text-sm text-gray-600">You have already sent an enquiry to this teacher.</p><MentorEnquiryStatus status={existingEnquiry.status} /></div>
        ) : (
          /* Form */
          <form onSubmit={handleSubmit} className="overflow-y-auto" style={{ maxHeight: "calc(90vh - 168px)" }}>
            <div className="px-6 py-5 flex flex-col gap-4">

              <Field label="Enquiring as" required>
                <Select
                  aria-label="Enquiring as"
                  value={enquirerType}
                  onValueChange={(value) => setEnquirerType(value as "student" | "parent")}
                  options={[{ value: "student", label: "Student" }, { value: "parent", label: "Parent" }]}
                />
              </Field>

              {/* Name */}
              <Field
                label="Your Name"
                required
                error={errors.name}
                icon={<AiOutlineUser className="w-4 h-4" />}
              >
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className={fieldCls(!!errors.name)}
                />
              </Field>

              {/* Phone */}
              <Field
                label="Phone Number"
                required
                error={errors.phone}
                icon={<AiOutlinePhone className="w-4 h-4" />}
              >
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  maxLength={10}
                  className={fieldCls(!!errors.phone)}
                />
              </Field>

              {/* Email */}
              <Field
                label="Email (optional)"
                icon={<AiOutlineMail className="w-4 h-4" />}
              >
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={fieldCls(false)}
                />
              </Field>

              {/* Subject + Grade — side by side */}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Subject" required>
                  <Select
                    aria-label="Subject"
                    value={subject}
                    onValueChange={setSubject}
                    options={Array.from(new Set([...teacher.courses, ...SUBJECTS])).map((subject) => ({ value: subject, label: subject }))}
                    required
                  />
                </Field>

                <Field label="Grade / Class" required error={errors.grade}>
                  <Select
                    aria-label="Grade / Class"
                    value={grade}
                    onValueChange={setGrade}
                    options={[{ value: "", label: "Select grade" }, ...GRADES.map((grade) => ({ value: grade, label: grade }))]}
                    invalid={!!errors.grade}
                    required
                  />
                </Field>
              </div>

              {/* Message */}
              <Field label="Message" required error={errors.message}>
                <textarea
                  ref={messageRef}
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    if (errors.message) setErrors((current) => ({ ...current, message: "" }));
                  }}
                  placeholder="Tell the teacher about your current level, goals, or any challenges…"
                  rows={3}
                  className={`w-full px-3 py-2.5 text-sm text-gray-900 border rounded-xl outline-none resize-none placeholder:text-gray-400 transition-all ${
                    errors.message
                      ? "border-red-300 bg-red-50 focus:border-red-400 focus:ring-2 focus:ring-red-100"
                      : "border-gray-200 focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
                  }`}
                />
              </Field>

              {/* Privacy note */}
              {errors.profile && (
                <p role="status" className="text-xs text-amber-700">
                  {errors.profile}
                </p>
              )}
              <p className="text-[11px] text-gray-400 -mt-1">
                TutorNear&apos;s team will use these details to follow up on your enquiry about {teacher.name}.
              </p>
            </div>

            {/* Submit footer */}
            <div className="sticky bottom-0 bg-white border-t border-gray-100 px-6 py-4">
              {errors.submit && (
                <p role="alert" className="text-sm text-red-600 mb-3">
                  {errors.submit}
                </p>
              )}
              <TeacherEnquiryButton
                isAvailable={isAvailable}
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-60 disabled:hover:translate-y-0 disabled:hover:shadow-none flex items-center justify-center gap-2"
                style={{ background: ORANGE }}
              >
                {loading ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Sending…
                  </>
                ) : (
                  "📩 Send Inquiry"
                )}
              </TeacherEnquiryButton>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

/* ── Helpers ─────────────────────────────────────── */

function fieldCls(hasError: boolean) {
  return `w-full pl-9 pr-3 py-2.5 text-sm text-gray-900 border rounded-xl outline-none placeholder:text-gray-400 transition-all ${
    hasError
      ? "border-red-300 bg-red-50 focus:border-red-400 focus:ring-2 focus:ring-red-100"
      : "border-gray-200 focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
  }`;
}

function Field({
  label, required, error, icon, children,
}: {
  label: string; required?: boolean; error?: string; icon?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <div>
      <label className="text-xs font-semibold text-gray-700 block mb-1.5">
        {label}{required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      {icon ? (
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none">
            {icon}
          </span>
          {children}
        </div>
      ) : children}
      {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
    </div>
  );
}
