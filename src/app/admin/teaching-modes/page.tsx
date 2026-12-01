import type { Metadata } from "next";
import AdminReferenceList from "@/components/admin/AdminReferenceList";

export const metadata: Metadata = { title: "Teaching Modes · TutorNear" };

export default function AdminTeachingModesPage() {
  return <AdminReferenceList type="teaching-modes" />;
}
