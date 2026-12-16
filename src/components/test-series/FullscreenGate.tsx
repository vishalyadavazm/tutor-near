"use client";

import Link from "next/link";
import { FiMaximize, FiShield } from "react-icons/fi";
import { formatRemaining } from "@/lib/test-attempt";
import type { ExamFocusState } from "@/lib/exam-focus";
import { ErrorNote, primary, secondary } from "./TestUI";

export default function FullscreenGate({
  title,
  focus,
  remaining,
  attemptsHref,
  onEnter,
  onExit,
  pending,
  message,
}: {
  title: string;
  focus: ExamFocusState;
  remaining: number | null;
  attemptsHref: string;
  onEnter: () => void;
  onExit: (event: React.MouseEvent<HTMLAnchorElement>) => void;
  pending: boolean;
  message: string;
}) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#F5F7FB] px-4 py-8 text-brand-navy">
      <section
        aria-labelledby="fullscreen-title"
        className="w-full max-w-xl rounded-3xl border border-gray-200 bg-white p-6 shadow-sm sm:p-9"
      >
        <span className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-brand-orange">
          <FiShield aria-hidden="true" className="h-7 w-7" />
        </span>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-orange">
          {title}
        </p>
        <h1 id="fullscreen-title" className="text-2xl font-bold">
          {focus.interruptions ? "Return to your test" : "Full-screen test"}
        </h1>
        <p
          role={focus.interruptions ? "alert" : "status"}
          className="mt-3 text-sm leading-7 text-gray-600"
        >
          {focus.message}
        </p>
        <p className="mt-3 text-sm leading-7 text-gray-600">
          Questions stay hidden until you return to full screen. Keep this test
          tab active.
        </p>
        <div className="my-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gray-50 p-4 text-sm">
          <span>Your timer continues</span>
          <strong
            role="timer"
            aria-label="Time remaining"
            className="font-mono tabular-nums"
          >
            {remaining == null ? "No time limit" : formatRemaining(remaining)}
          </strong>
        </div>
        {focus.interruptions > 0 && (
          <p className="mb-4 text-xs text-gray-500">
            Focus interruptions: {focus.interruptions}
          </p>
        )}
        {pending && (
          <p className="mb-3 text-xs text-orange-700">
            Your pending answer is kept. Return to full screen to save or
            discard it before leaving.
          </p>
        )}
        <ErrorNote message={focus.error || message} />
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className={primary}
            disabled={focus.entering}
            onClick={onEnter}
          >
            <FiMaximize aria-hidden="true" />
            {focus.entering
              ? "Opening full screen…"
              : focus.interruptions
                ? "Return to full screen"
                : "Enter full screen"}
          </button>
          <Link href={attemptsHref} onClick={onExit} className={secondary}>
            Exit test
          </Link>
        </div>
      </section>
    </main>
  );
}
