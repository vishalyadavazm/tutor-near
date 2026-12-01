import AuthLayout from "@/components/auth/AuthLayout";
import RegisterForm from "@/components/auth/RegisterForm";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Create Account · TutorNear",
  description: "Join TutorNear as a student, parent, or teacher and connect with the best tutors near you.",
};

export default async function RegisterPage({ searchParams }: {
  searchParams: Promise<{ role?: string | string[] }>;
}) {
  const { role } = await searchParams;
  const initialUserType = role === "student" || role === "teacher" ? role : null;
  return (
    <AuthLayout>
      <RegisterForm initialUserType={initialUserType} />
    </AuthLayout>
  );
}
