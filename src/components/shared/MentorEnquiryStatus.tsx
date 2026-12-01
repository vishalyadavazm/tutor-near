import Link from "next/link";

export default function MentorEnquiryStatus({ status }: { status?: string | null }) {
  return (
    <div role="status" className="w-full rounded-xl border border-orange-100 bg-orange-50/60 px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-brand-navy">Enquiry status</span>
        <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-orange-700">{status?.trim() || "Status unavailable"}</span>
      </div>
      <Link href="/student/enquiries" className="mt-1.5 inline-block text-[11px] font-semibold text-brand-orange hover:underline">View my enquiries →</Link>
    </div>
  );
}
