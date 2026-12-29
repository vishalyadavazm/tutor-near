"use client";

import { useId, useState, type ReactNode } from "react";
import { FiBookOpen, FiFileText, FiUser } from "react-icons/fi";
import { usePermissions } from "@/components/test-series/PermissionsProvider";
import { TeacherPublishedTests } from "@/components/test-series/StudentTests";
import NotesCatalog from "@/components/notes/NotesCatalog";

type Tab = "overview" | "tests" | "notes";

export default function TeacherProfileTabs({
  teacherId,
  teacherName,
  initialTab = "overview",
  overview,
  reviews,
}: {
  teacherId: number;
  teacherName: string;
  initialTab?: Tab;
  overview: ReactNode;
  reviews: ReactNode;
}) {
  const access = usePermissions();
  const [selected, setSelected] = useState<Tab>(initialTab);
  const [testsOpened, setTestsOpened] = useState(initialTab === "tests");
  const [notesOpened, setNotesOpened] = useState(initialTab === "notes");
  const prefix = useId();
  const canViewTests = !access.error && access.can("test_series", "read");
  const canViewNotes = !access.error && access.can("notes", "read");
  const active =
    (selected === "tests" && !canViewTests) ||
    (selected === "notes" && !canViewNotes)
      ? "overview"
      : selected;
  const tabs = [
    { key: "overview" as const, label: "Overview", icon: FiUser },
    ...(canViewTests
      ? [{ key: "tests" as const, label: "Test series", icon: FiBookOpen }]
      : []),
    ...(canViewNotes
      ? [{ key: "notes" as const, label: "Notes", icon: FiFileText }]
      : []),
  ];
  function activate(tab: Tab) {
    setSelected(tab);
    if (tab === "tests") setTestsOpened(true);
    if (tab === "notes") setNotesOpened(true);
  }
  return (
    <div className="min-w-0">
      <div
        role="tablist"
        aria-label="Teacher profile sections"
        className="flex rounded-xl border border-gray-200 bg-white px-2 shadow-sm sm:gap-2 sm:px-3"
        onKeyDown={(event) => {
          const current = tabs.findIndex(
            (tab) =>
              `${prefix}-${tab.key}-tab` === (event.target as HTMLElement).id,
          );
          if (current < 0) return;
          const index =
            event.key === "ArrowRight"
              ? (current + 1) % tabs.length
              : event.key === "ArrowLeft"
                ? (current + tabs.length - 1) % tabs.length
                : event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? tabs.length - 1
                    : -1;
          if (index < 0) return;
          event.preventDefault();
          activate(tabs[index].key);
          event.currentTarget
            .querySelector<HTMLButtonElement>(`[data-tab="${tabs[index].key}"]`)
            ?.focus();
        }}
      >
        {tabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            id={`${prefix}-${key}-tab`}
            data-tab={key}
            type="button"
            role="tab"
            aria-selected={active === key}
            aria-controls={`${prefix}-${key}-panel`}
            tabIndex={active === key ? 0 : -1}
            onClick={() => activate(key)}
            className={`relative flex min-h-12 min-w-0 flex-1 items-center justify-center gap-2 px-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange sm:flex-none sm:px-4 sm:text-sm ${active === key ? "text-brand-orange after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-brand-orange" : "text-gray-500 hover:text-brand-navy"}`}
          >
            <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
            {label}
          </button>
        ))}
      </div>
      <div
        id={`${prefix}-overview-panel`}
        role="tabpanel"
        aria-labelledby={`${prefix}-overview-tab`}
        hidden={active !== "overview"}
        tabIndex={0}
        className="mt-4 rounded-xl focus-visible:outline-2 focus-visible:outline-brand-orange"
      >
        <div className="flex flex-col gap-4">
          {overview}
          {reviews}
        </div>
      </div>
      {canViewTests && (
        <div
          id={`${prefix}-tests-panel`}
          role="tabpanel"
          aria-labelledby={`${prefix}-tests-tab`}
          hidden={active !== "tests"}
          tabIndex={0}
          className="mt-4 rounded-xl focus-visible:outline-2 focus-visible:outline-brand-orange"
        >
          {testsOpened && (
            <TeacherPublishedTests
              teacherId={teacherId}
              teacherName={teacherName}
            />
          )}
        </div>
      )}
      {canViewNotes && (
        <div
          id={`${prefix}-notes-panel`}
          role="tabpanel"
          aria-labelledby={`${prefix}-notes-tab`}
          hidden={active !== "notes"}
          tabIndex={0}
          className="mt-4 rounded-xl focus-visible:outline-2 focus-visible:outline-brand-orange"
        >
          {notesOpened && (
            <NotesCatalog creatorId={teacherId} creatorName={teacherName} />
          )}
        </div>
      )}
    </div>
  );
}
