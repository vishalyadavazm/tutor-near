"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { FaGraduationCap } from "react-icons/fa";
import AuthTeacherShowcase from "@/components/auth/AuthTeacherShowcase";

interface AuthLayoutProps {
  children: ReactNode;
}

export default function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-white text-brand-navy lg:flex-row">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-brand-navy px-10 py-9 lg:flex lg:w-[45%] xl:w-[42%] xl:px-12">
        <div aria-hidden="true" className="pointer-events-none absolute -right-36 -top-48 h-[600px] w-[600px] rounded-full border-[60px] border-white/[0.025]" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 -left-32 h-[480px] w-[480px] rounded-full border border-white/10" />
        <Link href="/" aria-label="TutorNear home" className="relative z-10 inline-flex w-fit items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10"><FaGraduationCap className="h-5 w-5 text-white" aria-hidden="true" /></span>
          <span className="text-xl font-bold tracking-tight text-white">Tutor<span className="text-brand-orange">Near</span></span>
        </Link>
        <div className="relative z-10 mx-auto my-8 w-full max-w-sm space-y-7">
          <div>
            <h1 className="text-3xl font-semibold leading-tight tracking-tight text-white">Find a teacher for<br /><span className="text-[#FFAD77]">what you want to learn.</span></h1>
            <p className="mt-3 text-sm leading-6 text-slate-300">Explore verified profiles, compare qualifications and choose how you learn.</p>
          </div>
          <AuthTeacherShowcase />
        </div>
        <p className="relative z-10 text-xs text-slate-400">© {new Date().getFullYear()} TutorNear. All rights reserved.</p>
      </aside>

      <div className="flex flex-1 flex-col">
        <div className="flex h-16 items-center justify-between border-b border-gray-100 px-5 lg:hidden">
          <Link href="/" className="text-lg font-bold"><span className="text-brand-navy">Tutor</span><span className="text-brand-orange">Near</span></Link>
          <div className="flex items-center gap-5">
            <Link href="/login" className="text-sm font-medium text-gray-600 transition-colors hover:text-gray-900">Login</Link>
            <Link href="/register" className="rounded-lg bg-brand-orange px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90">Register</Link>
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center px-4 py-8 sm:px-8">
          <div className="w-full max-w-[460px]">{children}</div>
        </div>
      </div>
    </div>
  );
}
