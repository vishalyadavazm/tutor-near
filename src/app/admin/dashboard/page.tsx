import Link from "next/link";
import RequireAuth from "@/components/auth/RequireAuth";
import AdminStaffLink from "@/components/admin/AdminStaffLink";
import AdminTeacherVerificationLink from "@/components/admin/AdminTeacherVerificationLink";
import AdminTestLinks from "@/components/test-series/TestLinks";
import {
  AiOutlineBook,
  AiOutlineCheckCircle,
  AiOutlineInbox,
  AiOutlineRight,
  AiOutlineSafetyCertificate,
} from "react-icons/ai";

const NAVY = "#15213D";
const ORANGE = "#E8621A";

function AdminDashboardPage() {
  return (
    <main className="bg-[#F5F7FB] text-gray-900">

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <p className="text-sm font-semibold" style={{ color: ORANGE }}>ADMINISTRATION</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl" style={{ color: NAVY }}>
          Admin dashboard
        </h1>
        <p className="mt-2 text-sm text-gray-500">
          Choose an area to manage.
        </p>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <AdminTestLinks />
          <AdminStaffLink />
          <Link
            href="/admin/enquiries"
            className="group rounded-2xl border border-gray-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-md"
          >
            <div className="flex items-start justify-between">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                <AiOutlineInbox className="h-6 w-6" />
              </span>
              <AiOutlineRight className="mt-1 text-gray-400 transition group-hover:translate-x-1 group-hover:text-orange-600" />
            </div>
            <h2 className="mt-5 text-lg font-semibold" style={{ color: NAVY }}>Enquiries</h2>
            <p className="mt-2 text-sm leading-relaxed text-gray-500">
              Assign enquiries, update statuses, and manage remarks and follow-ups.
            </p>
          </Link>
          <Link
            href="/admin/courses"
            className="group rounded-2xl border border-gray-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-md"
          >
            <div className="flex items-start justify-between">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <AiOutlineBook className="h-6 w-6" />
              </span>
              <AiOutlineRight className="mt-1 text-gray-400 transition group-hover:translate-x-1 group-hover:text-orange-600" />
            </div>
            <h2 className="mt-5 text-lg font-semibold" style={{ color: NAVY }}>Courses</h2>
            <p className="mt-2 text-sm leading-relaxed text-gray-500">
              View the courses available to students and tutors.
            </p>
          </Link>
          <Link
            href="/admin/qualifications"
            className="group rounded-2xl border border-gray-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-md"
          >
            <div className="flex items-start justify-between">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-50 text-green-700">
                <AiOutlineSafetyCertificate className="h-6 w-6" />
              </span>
              <AiOutlineRight className="mt-1 text-gray-400 transition group-hover:translate-x-1 group-hover:text-orange-600" />
            </div>
            <h2 className="mt-5 text-lg font-semibold" style={{ color: NAVY }}>Qualifications</h2>
            <p className="mt-2 text-sm leading-relaxed text-gray-500">
              View the qualification options used in profiles.
            </p>
          </Link>
          <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-6 shadow-sm">
            <div className="flex items-start justify-between">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-50 text-purple-700">
                <AiOutlineCheckCircle className="h-6 w-6" />
              </span>
              <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-500">
                Coming soon
              </span>
            </div>
            <h2 className="mt-5 text-lg font-semibold" style={{ color: NAVY }}>
              Job Post Verification
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-gray-500">
              Review and verify job posts submitted by users.
            </p>
          </div>
          <AdminTeacherVerificationLink />
          <Link href="/admin/teaching-modes" className="group rounded-2xl border border-gray-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-md">
            <div className="flex items-start justify-between">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-50 text-sky-700"><AiOutlineBook className="h-6 w-6" /></span>
              <AiOutlineRight className="mt-1 text-gray-400 transition group-hover:translate-x-1 group-hover:text-orange-600" />
            </div>
            <h2 className="mt-5 text-lg font-semibold text-brand-navy">Teaching Modes</h2>
            <p className="mt-2 text-sm leading-relaxed text-gray-500">Manage where teachers can teach, such as online or home tuition.</p>
          </Link>
          <Link href="/admin/enquiry-statuses" className="group rounded-2xl border border-gray-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-md">
            <div className="flex items-start justify-between"><span className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-700"><AiOutlineCheckCircle className="h-6 w-6" /></span><AiOutlineRight className="mt-1 text-gray-400" /></div>
            <h2 className="mt-5 text-lg font-semibold text-brand-navy">Enquiry Statuses</h2>
            <p className="mt-2 text-sm text-gray-500">Manage the statuses available in your enquiry workflow.</p>
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function AdminPage() {
  return (
    <RequireAuth allowedRoles={["admin", "staff"]} loginPath="/admin">
      <AdminDashboardPage />
    </RequireAuth>
  );
}
